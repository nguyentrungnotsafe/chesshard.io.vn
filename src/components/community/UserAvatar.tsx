import React, { useEffect, useState } from 'react';
import { resolveAvatarUrl } from '../../utils/country';

interface UserAvatarProps {
  photoURL?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  photoURL,
  name,
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = resolveAvatarUrl(photoURL);

  useEffect(() => {
    setFailed(false);
  }, [photoURL]);

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-white/[0.12] bg-[#0A0E16] shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-full bg-[#131B2A] border border-[#CBB47E]/30 flex items-center justify-center font-semibold text-[#F2F0EC] shrink-0 ${className}`}
    >
      {(name || 'C').charAt(0).toUpperCase()}
    </div>
  );
};
