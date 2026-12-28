import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { History, Home, Play, Trophy, User, Users } from 'lucide-react';

export interface MobileTabLabels {
  home: string;
  play: string;
  community: string;
  rank: string;
  history: string;
  profile: string;
}

export function resolveMobileTabIndex(pathname: string): number {
  if (pathname === '/') return 0;
  if (pathname.startsWith('/play') || pathname.startsWith('/coach-trung')) return 1;
  if (pathname.startsWith('/community')) return 2;
  if (pathname.startsWith('/leaderboard')) return 3;
  if (pathname.startsWith('/history') || pathname.startsWith('/analysis')) return 4;
  if (
    pathname.startsWith('/profile') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/login')
  ) {
    return 5;
  }
  return -1;
}

interface MobileLiquidTabBarProps {
  labels: MobileTabLabels;
  communityBadge?: number;
}

export const MobileLiquidTabBar: React.FC<MobileLiquidTabBarProps> = ({
  labels,
  communityBadge = 0,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const trackRef = useRef<HTMLDivElement | null>(null);

  const items = useMemo(
    () => [
      { to: '/', label: labels.home, icon: Home, fillable: true, badge: 0 },
      { to: '/play', label: labels.play, icon: Play, fillable: true, badge: 0 },
      { to: '/community', label: labels.community, icon: Users, fillable: false, badge: communityBadge },
      { to: '/leaderboard', label: labels.rank, icon: Trophy, fillable: true, badge: 0 },
      { to: '/history', label: labels.history, icon: History, fillable: false, badge: 0 },
      { to: '/profile', label: labels.profile, icon: User, fillable: true, badge: 0 },
    ],
    [communityBadge, labels.community, labels.history, labels.home, labels.play, labels.profile, labels.rank],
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
      className="lg:hidden fixed left-[max(0.5rem,env(safe-area-inset-left))] right-[max(0.5rem,env(safe-area-inset-right))] sm:inset-x-6 ch-bottom-float z-40 mx-auto max-w-[468px] pointer-events-none"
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
        <div className="relative h-full w-full grid grid-cols-6 items-center overflow-hidden rounded-full">
          {/* Single clean sliding glass pill confined cleanly inside the capsule */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 w-1/6 rounded-full ch-liquid-pill ${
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
                className={`ch-liquid-tab-btn relative z-10 h-full w-full flex flex-col items-center justify-center gap-[3px] rounded-full text-[9px] sm:text-[9.5px] leading-none tracking-[0.01em] transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${
                  isActive ? 'text-white font-semibold' : 'text-white/75 font-medium'
                }`}
              >
                <span className="relative">
                  <Icon
                    className={`w-[19px] h-[19px] transition-transform duration-200 ${
                      isActive ? 'text-[#4092FF] scale-[1.04]' : 'scale-100'
                    }`}
                    strokeWidth={isActive ? 2.2 : 1.85}
                    fill={isActive && item.fillable ? 'currentColor' : 'none'}
                  />
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-500 text-white text-[8.5px] font-bold flex items-center justify-center leading-none tabular-nums ring-1 ring-[#0A0E16]">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-[54px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
