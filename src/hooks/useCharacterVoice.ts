import { useCallback, useEffect, useRef, useState } from 'react';
import { buildPublicAssetUrl, type AICharacterLine } from '../utils/aiCharacters';

export function useCharacterVoice(defaultEnabled = true) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(defaultEnabled);
  const [isPlaying, setIsPlaying] = useState(false);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlaying(false);
  }, []);

  const playLine = useCallback(
    (line: AICharacterLine | null | undefined, options?: { force?: boolean }) => {
      if (!line?.audioPublicPath) return;
      if (!voiceEnabled && !options?.force) return;

      const src = buildPublicAssetUrl(line.audioPublicPath, import.meta.env.BASE_URL || '/');

      if (!audioRef.current) {
        const audio = new Audio();
        audio.preload = 'auto';
        audio.addEventListener('ended', () => setIsPlaying(false));
        audio.addEventListener('error', () => setIsPlaying(false));
        audio.addEventListener('pause', () => {
          if (audio.ended || audio.currentTime === 0) {
            setIsPlaying(false);
          }
        });
        audioRef.current = audio;
      }

      const audio = audioRef.current;
      audio.pause();
      audio.src = src;
      audio.currentTime = 0;
      setIsPlaying(true);

      audio.play().catch(() => {
        setIsPlaying(false);
      });
    },
    [voiceEnabled],
  );

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stop();
      }
      return next;
    });
  }, [stop]);

  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.src = '';
        audioRef.current = null;
      }
    };
  }, []);

  return {
    voiceEnabled,
    isPlaying,
    playLine,
    stop,
    toggleVoice,
  };
}
