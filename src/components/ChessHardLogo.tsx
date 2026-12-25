import React from 'react';

interface LogoProps {
  size?: number;
  showText?: boolean;
  compact?: boolean;
}

export const ChessHardLogo: React.FC<LogoProps> = ({ size = 34, showText = true, compact = false }) => {
  return (
    <div className="flex items-center gap-3 shrink-0 select-none">
      <svg
        viewBox="0 0 48 48"
        width={size}
        height={size}
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="45"
          height="45"
          rx="6"
          stroke="rgba(242,240,236,0.18)"
          strokeWidth="1.2"
        />
        <path d="M13 38.5H35V40.5H13V38.5Z" fill="#4092FF" />
        <path
          d="M15.5 36L17.5 29C14.8 27.6 13.5 24.8 14.6 21.5L16 17.5L11.5 16C11 15.8 10.9 15 11.4 14.6L17.2 8.8C18 8 19 7.6 20.1 7.6L21.3 5.8C21.8 5.2 22.8 5.3 23.2 6.1L24.5 8.5C31.2 9.4 35.8 14.5 35.1 22L32.1 36H15.5Z"
          stroke="#F2F0EC"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M22.5 14.5L27 16.8M20.5 23L28 24.8" stroke="#4092FF" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
      {showText && (
        <span
          className={`font-display font-semibold tracking-[0.01em] whitespace-nowrap shrink-0 leading-none ${
            compact ? 'text-[22px]' : 'text-[26px]'
          }`}
        >
          <span className="text-[#F2F0EC]">Chess</span>
          <span className="text-[#4092FF] font-bold">Hard</span>
        </span>
      )}
    </div>
  );
};
