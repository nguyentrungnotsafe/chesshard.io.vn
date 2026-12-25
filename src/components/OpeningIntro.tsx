import React, { useEffect, useState } from 'react';

const INTRO_SESSION_KEY = 'ch_opening_intro_seen';

export const OpeningIntro: React.FC = () => {
  const [visible, setVisible] = useState(() => {
    try {
      if (typeof window === 'undefined') return false;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
      return window.sessionStorage.getItem(INTRO_SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!visible) return;
    try {
      window.sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className="ch-intro-overlay fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#06080D] pointer-events-none select-none overflow-hidden"
      aria-hidden="true"
    >
      {/* Subtle atmospheric sapphire glow */}
      <div
        className="absolute w-[520px] h-[520px] rounded-full blur-3xl opacity-25"
        style={{
          background:
            'radial-gradient(circle, rgba(29,114,243,0.45) 0%, rgba(203,180,126,0.08) 48%, rgba(6,8,13,0) 75%)',
        }}
      />

      <div className="relative flex flex-col items-center gap-5 px-6">
        {/* Fine-line Knight Crest */}
        <svg
          width="54"
          height="54"
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="ch-intro-crest shrink-0"
        >
          <rect
            x="2"
            y="2"
            width="36"
            height="36"
            rx="8"
            stroke="rgba(242,240,236,0.22)"
            strokeWidth="1.2"
          />
          <path
            d="M27.8 30.8H12.2v-2.1l2.4-2.2c.6-2.5 1.1-5.4 2.1-7.9l-2.6-1.4-.9-2.8 4.4-4.2 1.2-2.2 2.4 2c2.5 1 4.6 3.5 4.8 7 .1 2.2-.8 4.2-2.5 5.4l1.9 4.1 2.4 2.2v2.1Z"
            stroke="#F2F0EC"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="12.2"
            y1="30.8"
            x2="27.8"
            y2="30.8"
            stroke="#4092FF"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>

        <div className="ch-intro-word text-3xl sm:text-4xl font-bold tracking-[-0.02em] leading-none">
          <span className="text-[#F2F0EC]">Chess</span>
          <span className="text-[#4092FF]">Hard</span>
        </div>

        <div className="ch-intro-line w-36 h-px bg-gradient-to-r from-transparent via-[#4092FF] to-transparent" />

        <p className="ch-intro-tag text-[11px] uppercase tracking-[0.28em] text-[#8E97A6]">
          Think Deeper · Play Harder
        </p>
      </div>
    </div>
  );
};
