import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { History, Home, Play, Trophy, User } from 'lucide-react';

export interface MobileTabLabels {
  home: string;
  play: string;
  rank: string;
  history: string;
  profile: string;
}

export function resolveMobileTabIndex(pathname: string): number {
  if (pathname === '/') return 0;
  if (pathname.startsWith('/play') || pathname.startsWith('/coach-trung')) return 1;
  if (pathname.startsWith('/leaderboard')) return 2;
  if (pathname.startsWith('/history') || pathname.startsWith('/analysis')) return 3;
  if (
    pathname.startsWith('/profile') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/login')
  ) {
    return 4;
  }
  return -1;
}

interface MobileLiquidTabBarProps {
  labels: MobileTabLabels;
}

export const MobileLiquidTabBar: React.FC<MobileLiquidTabBarProps> = ({ labels }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const trackRef = useRef<HTMLDivElement | null>(null);

  // Keep ChessHard's exact original 5 mobile navigation items and order
  const items = useMemo(
    () => [
      { to: '/', label: labels.home, icon: Home, fillable: true },
      { to: '/play', label: labels.play, icon: Play, fillable: true },
      { to: '/leaderboard', label: labels.rank, icon: Trophy, fillable: true },
      { to: '/history', label: labels.history, icon: History, fillable: false },
      { to: '/profile', label: labels.profile, icon: User, fillable: true },
    ],
    [labels.history, labels.home, labels.play, labels.profile, labels.rank],
  );

  const routeIndex = resolveMobileTabIndex(location.pathname);
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const [dragState, setDragState] = useState<{
    active: boolean;
    fraction: number;
    pointerId: number;
    startX: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Clear optimistic tab lock as soon as React Router settles on the new pathname
  useEffect(() => {
    setPendingIndex(null);
  }, [location.pathname]);

  // Safety net: clear stuck drag states if the window loses focus on mobile Chrome
  useEffect(() => {
    const clearDrag = () => setDragState(null);
    window.addEventListener('blur', clearDrag);
    return () => window.removeEventListener('blur', clearDrag);
  }, []);

  const isDragging = Boolean(dragState?.active);
  const settledIndex = pendingIndex !== null ? pendingIndex : routeIndex;
  const displayedIndex = isDragging
    ? Math.max(0, Math.min(items.length - 1, Math.round(dragState!.fraction)))
    : settledIndex;

  const pillVisible = isDragging || settledIndex >= 0;
  const pillFraction = isDragging ? dragState!.fraction : Math.max(0, settledIndex);

  const computeFraction = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return Math.max(0, settledIndex);
    const rect = el.getBoundingClientRect();
    const slotWidth = rect.width / items.length;
    if (slotWidth <= 0) return Math.max(0, settledIndex);
    const raw = (clientX - rect.left - slotWidth / 2) / slotWidth;
    return Math.max(0, Math.min(items.length - 1, raw));
  };

  const releaseCaptureSafe = (pointerId: number) => {
    const el = trackRef.current;
    if (el?.hasPointerCapture?.(pointerId)) {
      try {
        el.releasePointerCapture(pointerId);
      } catch {
        // Ignore release failures
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    suppressClickRef.current = false;
    setDragState({
      active: false,
      fraction: Math.max(0, settledIndex),
      pointerId: e.pointerId,
      startX: e.clientX,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState || dragState.pointerId !== e.pointerId) return;
    const dist = Math.abs(e.clientX - dragState.startX);
    if (!dragState.active && dist < 10) return;
    if (!dragState.active && trackRef.current) {
      try {
        trackRef.current.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    }
    setDragState({
      ...dragState,
      active: true,
      fraction: computeFraction(e.clientX),
    });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState || dragState.pointerId !== e.pointerId) return;
    if (dragState.active) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 140);
      const targetIndex = Math.max(0, Math.min(items.length - 1, Math.round(dragState.fraction)));
      const target = items[targetIndex];
      if (target && targetIndex !== routeIndex) {
        setPendingIndex(targetIndex);
        navigate(target.to);
      }
      releaseCaptureSafe(e.pointerId);
    }
    setDragState(null);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    releaseCaptureSafe(e.pointerId);
    setDragState(null);
  };

  return (
    <nav
      className="lg:hidden fixed inset-x-3 sm:inset-x-6 ch-bottom-float z-40 mx-auto max-w-[432px] pointer-events-none"
      aria-label="Điều hướng di động"
    >
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={() => setDragState(null)}
        className="pointer-events-auto relative h-[62px] p-[4px] rounded-full ch-liquid-tabbar select-none touch-none"
      >
        <div className="relative h-full w-full grid grid-cols-5 items-center overflow-hidden rounded-full">
          {/* Single clean sliding glass pill confined cleanly inside the capsule */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 w-1/5 rounded-full ch-liquid-pill ${
              isDragging ? 'ch-liquid-pill-dragging' : 'ch-liquid-pill-resting'
            } ${pillVisible ? 'opacity-100' : 'opacity-0'}`}
            style={{
              transform: isDragging
                ? `translate3d(${pillFraction * 100}%, 0, 0) scaleX(1.03)`
                : `translate3d(${pillFraction * 100}%, 0, 0)`,
            }}
          />

          {items.map((item, idx) => {
            const Icon = item.icon;
            const isActive = displayedIndex === idx;

            return (
              <button
                key={item.to}
                type="button"
                aria-current={routeIndex === idx ? 'page' : undefined}
                onClick={() => {
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                  }
                  if (idx !== routeIndex) {
                    setPendingIndex(idx);
                    navigate(item.to);
                  } else if (item.to !== location.pathname) {
                    navigate(item.to);
                  }
                }}
                className={`ch-liquid-tab-btn relative z-10 h-full w-full flex flex-col items-center justify-center gap-[3px] rounded-full text-[10px] leading-none tracking-[0.01em] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${
                  isActive ? 'text-white font-semibold' : 'text-white/75 font-medium'
                }`}
              >
                <Icon
                  className={`w-[20px] h-[20px] transition-transform duration-200 ${
                    isActive ? 'text-[#4092FF] scale-[1.04]' : 'scale-100'
                  }`}
                  strokeWidth={isActive ? 2.2 : 1.85}
                  fill={isActive && item.fillable ? 'currentColor' : 'none'}
                />
                <span className="truncate max-w-[60px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
