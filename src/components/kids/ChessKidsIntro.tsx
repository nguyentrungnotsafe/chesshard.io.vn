import React, { useEffect, useState } from 'react';
import coachAlexImg from '../../assets/images/coach_alex_avatar_1798644445865.jpg';

interface ChessKidsIntroProps {
  onDone: () => void;
}

const INTRO_DURATION_MS = 1750;

export const ChessKidsIntro: React.FC<ChessKidsIntroProps> = ({ onDone }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = prefersReduced ? 60 : INTRO_DURATION_MS;
    const timer = window.setTimeout(onDone, delay);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang mở ChessKids"
      onClick={onDone}
      className="ck-intro-overlay fixed inset-0 z-[120] flex flex-col items-center justify-center px-6 bg-gradient-to-b from-white via-[#F0F9FF] to-[#DBEAFE] cursor-pointer select-none overflow-hidden"
    >
      {/* Subtle geometric board motif in background (compositor-only float) */}
      <div
        aria-hidden="true"
        className="ck-intro-float-a absolute top-[14%] left-[12%] w-12 h-12 rounded-2xl bg-[#BAE6FD]/55 rotate-12"
      />
      <div
        aria-hidden="true"
        className="ck-intro-float-b absolute bottom-[18%] right-[14%] w-16 h-16 rounded-3xl bg-[#93C5FD]/40 -rotate-12"
      />
      <div
        aria-hidden="true"
        className="ck-intro-float-b absolute top-[22%] right-[18%] w-6 h-6 rounded-full bg-[#38BDF8]/45"
      />
      <div
        aria-hidden="true"
        className="ck-intro-float-a absolute bottom-[24%] left-[18%] w-8 h-8 rounded-lg bg-[#60A5FA]/30 rotate-45"
      />

      {/* Central smiling Coach Alex emblem + knight crest */}
      <div className="relative flex flex-col items-center text-center max-w-sm w-full">
        <div className="relative mb-6">
          <div className="ck-intro-avatar w-28 h-28 sm:w-32 sm:h-32 rounded-[2rem] overflow-hidden bg-white p-1.5 shadow-xl shadow-[#0284C7]/15 ring-4 ring-white">
            <div className="w-full h-full rounded-[1.6rem] overflow-hidden bg-[#EFF6FF] flex items-center justify-center">
              {imgFailed ? (
                <span className="text-3xl font-bold text-[#0284C7]">AX</span>
              ) : (
                <img
                  src={coachAlexImg}
                  alt="HLV Alex"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover object-top"
                />
              )}
            </div>
          </div>

          <div
            aria-hidden="true"
            className="ck-intro-crest absolute -bottom-2 -right-2 w-12 h-12 rounded-2xl bg-[#0284C7] border-[3px] border-white shadow-lg flex items-center justify-center"
          >
            <svg viewBox="0 0 28 28" className="w-7 h-7" aria-hidden="true">
              <path
                d="M17.5 6.8c-1.4-.4-2.8.1-3.8 1.2l-.9-.8-.8 1.4-2.1 1.7c-.5.4-.6 1.1-.3 1.7l.7 1.2c.3.5.9.7 1.5.5l1.3-.4-.6 2.1-3.3 4.3h10.2l-.4-2.2c.8-1.4 1.3-3.1 1.3-4.9 0-2.6-1-4.8-2.8-5.8Z"
                fill="#FFFFFF"
              />
              <rect x="8.2" y="20.6" width="11.6" height="2" rx="1" fill="#BAE6FD" />
            </svg>
          </div>
        </div>

        <h1 className="ck-intro-word font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
          <span className="text-[#0C4A6E]">Chess</span>
          <span className="text-[#0284C7]">Kids</span>
        </h1>

        <p className="ck-intro-sub text-[15px] sm:text-[16px] font-medium text-[#0369A1] mt-3">
          Học &amp; chơi cờ vua vui cùng HLV Alex
        </p>

        <div className="w-48 h-1.5 rounded-full bg-[#BAE6FD]/80 overflow-hidden mt-7">
          <div className="ck-intro-progress h-full w-full rounded-full bg-[#0284C7]" />
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDone();
        }}
        className="absolute bottom-[max(1.75rem,env(safe-area-inset-bottom))] px-4 py-2 rounded-lg text-[13px] font-semibold text-[#0369A1] hover:bg-white/70 transition-colors cursor-pointer"
      >
        Bỏ qua
      </button>
    </div>
  );
};
