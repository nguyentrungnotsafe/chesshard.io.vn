import { useCallback, useEffect, useRef, useState } from 'react';
import { isKnownStaticHost, requestTrungTts, TrungApiError, type MaleVoiceId } from '../services/trungService';

export interface TrungVoiceState {
  isLoading: boolean;
  isSpeaking: boolean;
  autoSpeak: boolean;
  rate: number;
  voice: MaleVoiceId;
  voiceSource: 'azure' | null;
  ttsUnavailable: boolean;
  geminiUnavailable: boolean;
  notice: string | null;
  error: string | null;
  activeText: string | null;
  setAutoSpeak: (val: boolean) => void;
  setRate: (rate: number) => void;
  setVoice: (voice: MaleVoiceId) => void;
  speak: (text: string, opts?: { force?: boolean; retryGemini?: boolean }) => Promise<void>;
  markGeminiUnavailable: (reason?: string) => void;
  retryGemini: () => void;
  stop: () => void;
  clearError: () => void;
}

const PREFS_KEY = 'ch_trung_voice_prefs';
const STATIC_HOST_TTS_NOTICE =
  'Giọng nói Microsoft Azure AI Speech cần kết nối qua máy chủ ChessHard.';

function loadPrefs(): { autoSpeak: boolean; rate: number; voice: MaleVoiceId } {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { autoSpeak: true, rate: 1.0, voice: 'Charon' };
    const parsed = JSON.parse(raw);
    const rate = parsed.rate === 0.9 || parsed.rate === 1.15 ? parsed.rate : 1.0;
    const voice: MaleVoiceId =
      parsed.voice === 'Fenrir' || parsed.voice === 'Puck' ? parsed.voice : 'Charon';
    return {
      autoSpeak: typeof parsed.autoSpeak === 'boolean' ? parsed.autoSpeak : true,
      rate,
      voice,
    };
  } catch {
    return { autoSpeak: true, rate: 1.0, voice: 'Charon' };
  }
}

function savePrefs(prefs: { autoSpeak: boolean; rate: number; voice: MaleVoiceId }) {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

export function useTrungVoice(): TrungVoiceState {
  const initial = loadPrefs();
  const [autoSpeak, setAutoSpeakState] = useState(initial.autoSpeak);
  const [rate, setRateState] = useState(initial.rate);
  const [voice, setVoiceState] = useState<MaleVoiceId>(initial.voice);
  const [voiceSource, setVoiceSource] = useState<'azure' | null>(null);
  const [ttsUnavailable, setTtsUnavailable] = useState(() => isKnownStaticHost());
  const [geminiUnavailable, setGeminiUnavailable] = useState(() => isKnownStaticHost());
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeText, setActiveText] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cacheRef = useRef<Map<string, string>>(new Map());
  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const ttsUnavailableRef = useRef(isKnownStaticHost());

  const stop = useCallback(() => {
    requestSeqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsLoading(false);
    setIsSpeaking(false);
    setActiveText(null);
  }, []);

  const setAutoSpeak = useCallback(
    (val: boolean) => {
      setAutoSpeakState(val);
      savePrefs({ autoSpeak: val, rate, voice });
      if (!val) stop();
    },
    [rate, stop, voice],
  );

  const setRate = useCallback(
    (nextRate: number) => {
      setRateState(nextRate);
      savePrefs({ autoSpeak, rate: nextRate, voice });
      if (audioRef.current) {
        audioRef.current.playbackRate = nextRate;
      }
    },
    [autoSpeak, voice],
  );

  const setVoice = useCallback(
    (nextVoice: MaleVoiceId) => {
      setVoiceState(nextVoice);
      savePrefs({ autoSpeak, rate, voice: nextVoice });
    },
    [autoSpeak, rate],
  );

  // Kept independent from Azure AI Speech so chat fallback never disables Coach Trung's voice
  const markGeminiUnavailable = useCallback((reason?: string) => {
    setGeminiUnavailable(true);
    if (reason) setNotice(reason);
  }, []);

  const retryGemini = useCallback(() => {
    setGeminiUnavailable(false);
    setNotice(null);
    setError(null);
  }, []);

  const speak = useCallback(
    async (text: string, opts?: { force?: boolean; retryGemini?: boolean }) => {
      const clean = text.trim();
      if (!clean) return;
      if (!opts?.force && !autoSpeak) return;

      stop();
      setError(null);
      const seq = requestSeqRef.current;

      if (ttsUnavailableRef.current) {
        if (opts?.force) {
          setError(STATIC_HOST_TTS_NOTICE);
        }
        return;
      }

      const cacheKey = `${voice}|${clean}`;

      try {
        let blobUrl = cacheRef.current.get(cacheKey);
        if (!blobUrl) {
          setIsLoading(true);
          setActiveText(clean);
          const controller = new AbortController();
          abortRef.current = controller;
          const res = await requestTrungTts(
            { text: clean, voice },
            controller.signal,
          );
          if (seq !== requestSeqRef.current) return;
          blobUrl = base64ToBlobUrl(res.audioBase64, res.mimeType);
          if (cacheRef.current.size >= 40) {
            const firstKey = cacheRef.current.keys().next().value;
            if (firstKey) {
              const oldUrl = cacheRef.current.get(firstKey);
              if (oldUrl) URL.revokeObjectURL(oldUrl);
              cacheRef.current.delete(firstKey);
            }
          }
          cacheRef.current.set(cacheKey, blobUrl);
        }

        if (seq !== requestSeqRef.current) return;
        setIsLoading(false);
        setVoiceSource('azure');

        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.src = blobUrl;
        audio.playbackRate = rate;
        audio.onended = () => {
          if (seq === requestSeqRef.current) {
            setIsSpeaking(false);
            setActiveText(null);
          }
        };
        audio.onerror = () => {
          if (seq === requestSeqRef.current) {
            setIsSpeaking(false);
            setActiveText(null);
            setError('Không thể phát âm thanh trên thiết bị này.');
          }
        };

        setIsSpeaking(true);
        setActiveText(clean);
        await audio.play();
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;

        if (err instanceof TrungApiError && err.code === 'STATIC_HOST') {
          ttsUnavailableRef.current = true;
          setTtsUnavailable(true);
          setIsLoading(false);
          setIsSpeaking(false);
          setActiveText(null);
          setVoiceSource(null);
          if (opts?.force) {
            setError(err.message);
          }
          return;
        }

        setIsLoading(false);
        setIsSpeaking(false);
        setActiveText(null);
        setVoiceSource(null);
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setError('Trình duyệt tạm chặn tự động phát. Bạn bấm nút "Nghe" để bật giọng HLV Trung.');
        } else if (opts?.force) {
          setError(
            err instanceof Error
              ? err.message
              : 'Không thể tạo giọng nói Microsoft Azure AI Speech.',
          );
        }
      }
    },
    [autoSpeak, rate, stop, voice],
  );

  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  return {
    isLoading,
    isSpeaking,
    autoSpeak,
    rate,
    voice,
    voiceSource,
    ttsUnavailable,
    geminiUnavailable,
    notice,
    error,
    activeText,
    setAutoSpeak,
    setRate,
    setVoice,
    speak,
    markGeminiUnavailable,
    retryGemini,
    stop,
    clearError: () => setError(null),
  };
}
