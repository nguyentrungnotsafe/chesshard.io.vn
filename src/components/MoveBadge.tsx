import React from 'react';
import type { MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/constants';

interface MoveBadgeProps {
  classification: MoveClassification;
  size?: number | 'full';
  className?: string;
  showTitle?: boolean;
  decorative?: boolean;
  ring?: boolean;
  elevated?: boolean;
}

const BADGE_SHADOW_COLORS: Record<MoveClassification, string> = {
  brilliant: '#127A7A',
  great: '#1C6294',
  best: '#46821F',
  excellent: '#4C8521',
  good: '#5B783D',
  book: '#765836',
  inaccuracy: '#A67C04',
  mistake: '#B06110',
  missed_win: '#A83F23',
  blunder: '#941419',
};

const renderGlyph = (classification: MoveClassification): React.ReactNode => {
  switch (classification) {
    case 'brilliant':
      return (
        <g fill="#FFFFFF">
          <rect x="6.9" y="5.1" width="3.5" height="9.4" rx="1.1" transform="rotate(6 8.65 9.8)" />
          <circle cx="8.15" cy="17.25" r="1.95" />
          <rect x="13.7" y="5.1" width="3.5" height="9.4" rx="1.1" transform="rotate(6 15.45 9.8)" />
          <circle cx="14.95" cy="17.25" r="1.95" />
        </g>
      );

    case 'great':
      return (
        <g fill="#FFFFFF">
          <rect x="10.05" y="4.7" width="3.9" height="9.9" rx="1.15" />
          <circle cx="12" cy="17.5" r="2.05" />
        </g>
      );

    case 'best':
      return (
        <path
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="0.9"
          strokeLinejoin="round"
          d="M12 4.3l2.28 4.86 5.34.68-3.92 3.7.99 5.3L12 16.26l-4.69 2.58.99-5.3-3.92-3.7 5.34-.68L12 4.3z"
        />
      );

    case 'excellent':
      return (
        <g fill="#FFFFFF">
          <rect x="5.4" y="10.9" width="2.9" height="6.8" rx="1.1" />
          <path d="M9.6 10.6l2.5-4.35c.4-.7 1.1-1.05 1.68-.85.62.22.92.95.74 1.85l-.55 2.75h3.25c1.18 0 1.98 1.02 1.72 2.2l-.88 3.95c-.22.98-1.06 1.65-2.06 1.65H10.9c-.74 0-1.3-.56-1.3-1.3v-5.9z" />
        </g>
      );

    case 'good':
      return (
        <path
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M6.4 12.6l3.75 3.75 7.45-7.8"
        />
      );

    case 'book':
      return (
        <g fill="#FFFFFF">
          <path d="M4.6 7.4c2.4-.7 4.75-.45 6.65.85v9.3c-1.9-1.2-4.25-1.45-6.65-.8V7.4z" />
          <path d="M19.4 7.4c-2.4-.7-4.75-.45-6.65.85v9.3c1.9-1.2 4.25-1.45 6.65-.8V7.4z" />
        </g>
      );

    case 'inaccuracy':
      return (
        <g fill="#FFFFFF">
          <path d="M5.4 8.9c.06-2.1 1.66-3.5 3.85-3.5 2.15 0 3.65 1.32 3.65 3.12 0 1.4-.72 2.35-2.02 3.1-.92.54-1.2 1.02-1.2 1.86v.46H7.22v-.72c0-1.44.6-2.38 1.8-3.08.88-.5 1.26-.98 1.26-1.62 0-.64-.46-1.08-1.15-1.08-.68 0-1.15.42-1.24 1.14L5.4 8.9z" />
          <circle cx="8.5" cy="17.25" r="1.5" />
          <rect x="14.9" y="5.65" width="2.8" height="8.5" rx="0.95" transform="rotate(6 16.3 9.9)" />
          <circle cx="15.85" cy="17.25" r="1.5" />
        </g>
      );

    case 'mistake':
      return (
        <g fill="#FFFFFF">
          <path d="M7.6 9.25c.14-2.55 2.02-4.25 4.6-4.25 2.66 0 4.42 1.56 4.42 3.85 0 1.72-.9 2.86-2.46 3.74-1.06.6-1.38 1.15-1.38 2.12v.46h-2.83v-.78c0-1.72.72-2.85 2.12-3.66 1.02-.58 1.44-1.1 1.44-1.84 0-.78-.56-1.3-1.38-1.3-.85 0-1.42.52-1.56 1.42L7.6 9.25z" />
          <circle cx="11.35" cy="17.75" r="1.78" />
        </g>
      );

    case 'missed_win':
      return (
        <path
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.45"
          strokeLinecap="round"
          d="M7.5 7.5l9 9M16.5 7.5l-9 9"
        />
      );

    case 'blunder':
      return (
        <g fill="#FFFFFF">
          <path d="M4.15 9.2c.12-2.2 1.7-3.65 3.92-3.65 2.25 0 3.72 1.32 3.72 3.25 0 1.42-.72 2.4-2.02 3.15-.84.48-1.08.92-1.08 1.72v.42H6.35v-.68c0-1.46.58-2.42 1.72-3.1.82-.48 1.16-.92 1.16-1.52 0-.64-.46-1.06-1.14-1.06-.7 0-1.16.44-1.26 1.18L4.15 9.2z" />
          <circle cx="7.52" cy="17.05" r="1.48" />
          <path d="M12.3 9.2c.12-2.2 1.7-3.65 3.92-3.65 2.25 0 3.72 1.32 3.72 3.25 0 1.42-.72 2.4-2.02 3.15-.84.48-1.08.92-1.08 1.72v.42H14.5v-.68c0-1.46.58-2.42 1.72-3.1.82-.48 1.16-.92 1.16-1.52 0-.64-.46-1.06-1.14-1.06-.7 0-1.16.44-1.26 1.18L12.3 9.2z" />
          <circle cx="15.67" cy="17.05" r="1.48" />
        </g>
      );
  }
};

export const MoveBadge: React.FC<MoveBadgeProps> = ({
  classification,
  size = 22,
  className = '',
  showTitle = true,
  decorative = false,
  ring = false,
  elevated = false,
}) => {
  const meta = CLASSIFICATION_META[classification];
  const shadowColor = BADGE_SHADOW_COLORS[classification];
  const isFull = size === 'full';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 rounded-full select-none ${
        ring ? 'ring-2 ring-[#0A0E16]' : ''
      } ${elevated ? 'drop-shadow-[0_3px_6px_rgba(0,0,0,0.48)]' : ''} ${className}`}
      style={isFull ? undefined : { width: size, height: size }}
      title={showTitle ? meta.labelVi : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : meta.labelVi}
      aria-hidden={decorative ? true : undefined}
      data-testid={decorative ? undefined : `move-badge-${classification}`}
    >
      <svg
        width={isFull ? '100%' : size}
        height={isFull ? '100%' : size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="block"
        aria-hidden="true"
      >
        <circle cx="12" cy="12.55" r="11" fill={shadowColor} />
        <circle cx="12" cy="11.65" r="11" fill={meta.badgeColor} />
        <g transform="translate(0 -0.35)">{renderGlyph(classification)}</g>
      </svg>
    </span>
  );
};
