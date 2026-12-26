import React, { useEffect, useState } from 'react';
import { buildPublicAssetUrl, type AICharacter } from '../utils/aiCharacters';

interface AiCharacterAvatarProps {
  character: AICharacter;
  size?: number;
  rounded?: 'full' | 'md';
  active?: boolean;
  className?: string;
}

export const AiCharacterAvatar: React.FC<AiCharacterAvatarProps> = ({
  character,
  size = 44,
  rounded = 'md',
  active = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = buildPublicAssetUrl(character.avatarPublicPath, import.meta.env.BASE_URL || '/');
  useEffect(() => {
    setImgFailed(false);
  }, [src]);
  const radiusClass = rounded === 'full' ? 'rounded-full' : 'rounded-[8px]';

  return (
    <div
      className={`relative shrink-0 overflow-hidden border bg-[#0E1420] flex items-center justify-center transition-colors ${radiusClass} ${
        active ? 'border-[#4092FF]' : 'border-white/15'
      } ${className}`}
      style={{ width: size, height: size }}
    >
      {!imgFailed ? (
        <img
          src={src}
          alt={character.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center"
        />
      ) : (
        <span className="font-display font-semibold text-[#DDE9FA] text-sm select-none">
          {character.initials}
        </span>
      )}
    </div>
  );
};
