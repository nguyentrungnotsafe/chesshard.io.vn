import React from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';

import trungAvatarImg from '../assets/images/coach_trung_portrait_1798117569781.jpg';

export const TRUNG_AVATAR_URL = trungAvatarImg;

interface CoachTrungAvatarProps {
  size?: number;
  speaking?: boolean;
}

export const CoachTrungAvatar: React.FC<CoachTrungAvatarProps> = ({ size = 44, speaking = false }) => {
  const [imgFailed, setImgFailed] = React.useState(false);

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden border bg-[#0E1420] flex items-center justify-center transition-colors ${
        speaking ? 'border-[#4092FF]' : 'border-white/15'
      }`}
      style={{ width: size, height: size }}
    >
      {!imgFailed ? (
        <img
          src={TRUNG_AVATAR_URL}
          alt="Huấn luyện viên cờ vua Trung"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span className="font-semibold text-[#DDE9FA] text-sm select-none">T</span>
      )}
    </div>
  );
};

export const VoiceWaveform: React.FC<{ active: boolean }> = ({ active }) => {
  const bars = [0, 120, 240, 100];
  return (
    <span className="inline-flex items-center gap-[3px] h-4" aria-hidden="true">
      {bars.map((delay, idx) => (
        <span
          key={idx}
          className={`w-[2px] h-3.5 rounded-full ${
            active ? 'bg-[#4092FF] ch-voice-bar' : 'bg-[#4B5565]/60 scale-y-[0.3]'
          }`}
          style={active ? { animationDelay: `${delay}ms` } : undefined}
        />
      ))}
    </span>
  );
};

interface VoiceControlButtonProps {
  text: string;
  isThisActive: boolean;
  isLoading: boolean;
  isSpeaking: boolean;
  onPlay: () => void;
  onStop: () => void;
  compact?: boolean;
}

export const VoiceControlButton: React.FC<VoiceControlButtonProps> = ({
  text,
  isThisActive,
  isLoading,
  isSpeaking,
  onPlay,
  onStop,
  compact = false,
}) => {
  if (!text.trim()) return null;

  const active = isThisActive && (isLoading || isSpeaking);

  return (
    <button
      type="button"
      onClick={active ? onStop : onPlay}
      className={`inline-flex items-center gap-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        active
          ? 'text-[#6BB0FF]'
          : 'text-[#8E97A6] hover:text-[#F2F0EC]'
      } ${compact ? 'px-1.5 py-1' : 'px-2.5 py-1.5 rounded-[6px] border border-white/[0.1] hover:border-[#4092FF]/50'}`}
      title={active ? 'Dừng đọc' : 'Nghe giọng Trung'}
      aria-label={active ? 'Dừng đọc' : 'Nghe giọng Trung'}
    >
      {isThisActive && isLoading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4092FF]" />
      ) : active ? (
        <Square className="w-3 h-3 fill-[#4092FF] text-[#4092FF]" />
      ) : (
        <Volume2 className="w-3.5 h-3.5" />
      )}
      {!compact && (
        <span>
          {isThisActive && isLoading ? 'Đang tạo giọng...' : active ? 'Dừng' : 'Nghe'}
        </span>
      )}
    </button>
  );
};
