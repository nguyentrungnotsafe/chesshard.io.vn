import { useCallback, useEffect, useRef, useState } from 'react';
import { isKnownStaticHost, requestTrungTts, TrungApiError, type MaleVoiceId } from '../services/trungService';

export interface TrungVoiceState {
  isLoading: boolean;
  isSpeaking: boolean;
  autoSpeak: boolean;
  rate: number;
  voice: MaleVoiceId;
  voiceSource: 'gemini' | 'browser' | null;
  hasBrowserViVoice: boolean;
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
const DEFAULT_UNAVAILABLE_NOTICE =
  'Tín dụng Gemini API đã hết (402). Đang dùng chế độ dự phòng cục bộ — bạn có thể nạp thêm tại AI Studio Billing hoặc Settings > Secrets.';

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
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function pickVietnameseMaleVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const viVoices = voices.filter((v) => /^vi\b|vietnam/i.test(`${v.lang} ${v.name}`));
  if (viVoices.length === 0) return null;
  const preferredMale = viVoices.find((v) =>
    /namminh|minh|hoang|nam\b|male/i.test(v.name),
  );
  return preferredMale ?? viVoices[0];
}

function pitchForVoiceId(voice: MaleVoiceId): number {
  if (voice === 'Fenrir') return 0.86;
  if (voice === 'Puck') return 0.98;
  return 0.91; // Charon — warm calm male tone
}

export function useTrungVoice(): TrungVoiceState {
  const initial = loadPrefs();
  const [autoSpeak, setAutoSpeakState] = useState(initial.autoSpeak);
  const [rate, setRateState] = useState(initial.rate);
  const [voice, setVoiceState] = useState<MaleVoiceId>(initial.voice);
  const [voiceSource, setVoiceSource] = useState<'gemini' | 'browser' | null>(null);
  const [hasBrowserViVoice, setHasBrowserViVoice] = useState<boolean>(() =>
    Boolean(pickVietnameseMaleVoice()),
  );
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
  const geminiUnavailableRef = useRef(isKnownStaticHost());
  const pendingRetryRef = useRef(false);

  const stop = useCallback(() => {
    requestSeqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore cancel issues
      }
    }
    setIsLoading(false);
    setIsSpeaking(false);
    setActiveText(null);
  }, []);

  const speakWithBrowser = useCallback(
    (
      text: string,
      seq: number,
      selectedVoice: MaleVoiceId,
      selectedRate: number,
      explicitTrigger = false,
    ) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsLoading(false);
        setIsSpeaking(false);
        setActiveText(null);
        setVoiceSource(null);
        if (explicitTrigger) {
          setError('Trình duyệt không hỗ trợ đọc giọng nói dự phòng.');
        }
        return;
      }

      const viVoice = pickVietnameseMaleVoice();
      setHasBrowserViVoice(Boolean(viVoice));
      if (!viVoice) {
        setIsLoading(false);
        setIsSpeaking(false);
        setActiveText(null);
        setVoiceSource(null);
        if (explicitTrigger) {
          setError('Thiết bị này chưa cài giọng tiếng Việt để đọc dự phòng.');
        }
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = viVoice.lang || 'vi-VN';
        utter.voice = viVoice;
        utter.rate = selectedRate;
        utter.pitch = pitchForVoiceId(selectedVoice);

        utter.onstart = () => {
          if (seq === requestSeqRef.current) {
            setIsLoading(false);
            setIsSpeaking(true);
            setVoiceSource('browser');
            setActiveText(text);
          }
        };
        utter.onend = () => {
          if (seq === requestSeqRef.current) {
            setIsSpeaking(false);
            setActiveText(null);
          }
        };
        utter.onerror = (evt) => {
          if (seq === requestSeqRef.current && evt.error !== 'interrupted' && evt.error !== 'canceled') {
            setIsSpeaking(false);
            setActiveText(null);
          }
        };

        setIsLoading(false);
        setIsSpeaking(true);
        setVoiceSource('browser');
        setActiveText(text);
        window.speechSynthesis.speak(utter);
      } catch {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
          setIsSpeaking(false);
          setActiveText(null);
        }
      }
    },
    [],
  );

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

  const markGeminiUnavailable = useCallback((reason?: string) => {
    geminiUnavailableRef.current = true;
    pendingRetryRef.current = false;
    setGeminiUnavailable(true);
    setNotice(reason || DEFAULT_UNAVAILABLE_NOTICE);
    setError(null);
  }, []);

  const retryGemini = useCallback(() => {
    geminiUnavailableRef.current = false;
    pendingRetryRef.current = true;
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

      const shouldRetry = Boolean(opts?.retryGemini || pendingRetryRef.current);
      if (opts?.retryGemini) {
        geminiUnavailableRef.current = false;
        pendingRetryRef.current = false;
        setGeminiUnavailable(false);
        setNotice(null);
      }

      // Skip Gemini TTS call cleanly while known unavailable (prevents repeated 402 logs/errors)
      if (geminiUnavailableRef.current) {
        speakWithBrowser(clean, seq, voice, rate, Boolean(opts?.force));
        return;
      }

      pendingRetryRef.current = false;
      const cacheKey = `${voice}|${clean}`;

      try {
        let blobUrl = cacheRef.current.get(cacheKey);
        if (!blobUrl) {
          setIsLoading(true);
          setActiveText(clean);
          const controller = new AbortController();
          abortRef.current = controller;
          const res = await requestTrungTts(
            { text: clean, voice, retry: shouldRetry },
            controller.signal,
          );
          if (seq !== requestSeqRef.current) return;
          blobUrl = base64ToBlobUrl(res.audioBase64, res.mimeType);
          if (cacheRef.current.size >= 25) {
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
        setVoiceSource('gemini');
        setNotice(null);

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
            setError('Không thể phát âm thanh trên trình duyệt.');
          }
        };

        setIsSpeaking(true);
        setActiveText(clean);
        await audio.play();
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;

        if (
          err instanceof TrungApiError &&
          (err.code === 'CREDITS_DEPLETED' ||
            err.code === 'AUTH_ERROR' ||
            err.code === 'STATIC_HOST')
        ) {
          geminiUnavailableRef.current = true;
          setGeminiUnavailable(true);
          setNotice(err.message);
          speakWithBrowser(clean, seq, voice, rate, Boolean(opts?.force));
          return;
        }

        setIsLoading(false);
        setIsSpeaking(false);
        setActiveText(null);
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setError('Trình duyệt tạm chặn tự động phát. Bạn bấm nút "Nghe" để bật giọng Trung.');
        } else {
          setError(err instanceof Error ? err.message : 'Không thể tạo giọng nói cho HLV Trung.');
        }
      }
    },
    [autoSpeak, rate, speakWithBrowser, stop, voice],
  );

  // Track async browser speechSynthesis voice list loading
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      setHasBrowserViVoice(Boolean(pickVietnameseMaleVoice()));
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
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
    hasBrowserViVoice,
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
