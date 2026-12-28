import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bot,
  GraduationCap,
  History,
  Home,
  LogOut,
  Play,
  Settings,
  Swords,
  Trophy,
  User,
  Users,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  subscribeToIncomingFriendRequests,
  subscribeToNotifications,
} from '../services/community';
import { getCountryFlag, getCountryLabel, resolveAvatarUrl } from '../utils/country';
import { t } from '../utils/i18n';
import { ChessHardLogo } from './ChessHardLogo';
import { MobileLiquidTabBar } from './MobileLiquidTabBar';
import { PWAInstallButton } from './PWAInstallButton';

export const Layout: React.FC = () => {
  const { firebaseUser, profile, settings, isOnline, toast, logout } = useApp();
  const labels = t(settings.language);
  const navigate = useNavigate();
  const location = useLocation();
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [pendingReqs, setPendingReqs] = useState(0);

  useEffect(() => {
    if (!firebaseUser) {
      setUnreadNotifs(0);
      setPendingReqs(0);
      return;
    }
    const uid = firebaseUser.uid;
    const unsubN = subscribeToNotifications(uid, (items) => {
      setUnreadNotifs(items.filter((n) => !n.read).length);
    });
    const unsubR = subscribeToIncomingFriendRequests(uid, (reqs) => {
      setPendingReqs(reqs.length);
    });
    return () => {
      unsubN();
      unsubR();
    };
  }, [firebaseUser]);

  const communityBadge = unreadNotifs + pendingReqs;

  const primaryNav = [
    { to: '/', label: labels.home, icon: Home, end: true },
    { to: '/play', label: labels.playNow, icon: Play, end: true },
    { to: '/play/ai', label: labels.playAI, icon: Bot },
    { to: '/coach-trung', label: labels.coachTrung, icon: GraduationCap },
    { to: '/play/online', label: labels.playOnline, icon: Swords },
  ];

  const clubNav = [
    { to: '/community', label: labels.community, icon: Users, badge: communityBadge },
    { to: '/leaderboard', label: labels.leaderboard, icon: Trophy },
    { to: '/history', label: labels.history, icon: History },
    { to: '/analysis', label: labels.analysis, icon: BarChart3 },
  ];

  const accountNav = [
    { to: '/profile', label: labels.profile, icon: User },
    { to: '/settings', label: labels.settings, icon: Settings },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderNavItem = (item: {
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    end?: boolean;
    badge?: number;
  }) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        className={({ isActive }) =>
          `group relative flex items-center gap-3 px-3 py-1 text-[13px] transition-colors whitespace-nowrap min-h-[30px] ${
            isActive
              ? 'text-[#F2F0EC] font-medium'
              : 'text-[#848D9C] hover:text-[#E2E0DA] font-normal'
          }`
        }
      >
        {({ isActive }) => (
          <>
            <span
              className={`absolute left-0 top-1/2 -translate-y-1/2 w-[2px] transition-all duration-150 ${
                isActive ? 'h-4 bg-[#4092FF]' : 'h-0 bg-transparent group-hover:h-2.5 group-hover:bg-white/20'
              }`}
              aria-hidden="true"
            />
            <Icon className={`w-[15px] h-[15px] shrink-0 transition-colors ${isActive ? 'text-[#4092FF]' : 'text-[#636D7D] group-hover:text-[#A3ACB9]'}`} />
            <span className="truncate flex-1">{item.label}</span>
            {item.badge && item.badge > 0 ? (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            ) : null}
          </>
        )}
      </NavLink>
    );
  };

  return (
    <div className="min-h-[100dvh] flex bg-[var(--ch-bg-main)] text-[var(--ch-text-light)]">
      {/* Desktop tailored left rail */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-[248px] lg:fixed lg:inset-y-0 lg:left-0 bg-[var(--ch-bg-nav)] border-r border-[var(--ch-border)] z-30"
        aria-label="Điều hướng chính"
      >
        <div className="px-6 pt-4 pb-3.5 border-b border-[var(--ch-border)]">
          <NavLink to="/" className="inline-block focus-visible:outline-none">
            <ChessHardLogo size={30} />
          </NavLink>
          <p className="text-[11px] text-[#6E7787] mt-2 tracking-[0.06em]">
            Think Deeper. Play Harder.
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto ch-scroll px-4 py-2.5 space-y-2">
          <div className="space-y-0.5">{primaryNav.map(renderNavItem)}</div>

          <div className="space-y-0.5 pt-2 border-t border-[var(--ch-border)]">
            <p className="px-3 pb-0.5 text-[10.5px] text-[#5D6675] tracking-[0.04em]">Câu lạc bộ</p>
            {clubNav.map(renderNavItem)}
          </div>

          <div className="space-y-0.5 pt-2 border-t border-[var(--ch-border)]">
            <p className="px-3 pb-0.5 text-[10.5px] text-[#5D6675] tracking-[0.04em]">Tài khoản</p>
            {accountNav.map(renderNavItem)}
          </div>
        </nav>

        <div className="px-5 py-2.5 border-t border-[var(--ch-border)] space-y-2">
          <PWAInstallButton fullWidth />

          {firebaseUser ? (
            <div className="flex items-center gap-3 pt-1">
              <div className="w-8 h-8 rounded-full bg-[#131926] border border-white/10 flex items-center justify-center text-xs font-medium text-[#F2F0EC] overflow-hidden shrink-0">
                {profile?.photoURL ? (
                  <img
                    src={resolveAvatarUrl(profile.photoURL)}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (profile?.displayName?.[0] ?? firebaseUser.email?.[0] ?? 'C').toUpperCase()
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-[#F2F0EC] truncate flex items-center gap-1">
                  <span className="truncate">{profile?.displayName ?? 'Kỳ thủ'}</span>
                  <span className="shrink-0 text-[12px]" title={getCountryLabel(profile?.country)}>
                    {getCountryFlag(profile?.country)}
                  </span>
                </p>
                <p className="text-[11px] text-[#848D9C] tabular-nums">
                  {profile?.rating ?? 1200} ELO
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                aria-label={labels.logout}
                title={labels.logout}
                className="p-2 text-[#6E7787] hover:text-[#F06A6A] transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <NavLink
              to="/login"
              className="flex items-center justify-center w-full rounded-[6px] ch-btn-primary py-2.5 text-[13px] font-medium tracking-[0.01em] min-h-[40px]"
            >
              {labels.login}
            </NavLink>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-[248px]">
        {/* Refined mobile top bar (preserves full 56px height below notch/Dynamic Island) */}
        <header className="lg:hidden sticky top-0 z-30 bg-[var(--ch-bg-nav)]/95 backdrop-blur-md border-b border-[var(--ch-border)] pt-[env(safe-area-inset-top)]">
          <div className="flex items-center justify-between h-14 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
            <NavLink to="/" aria-label="ChessHard Trang chủ" className="shrink-0">
              <ChessHardLogo size={26} compact />
            </NavLink>
            <div className="flex items-center gap-2.5">
              <NavLink
                to="/settings"
                aria-label={labels.settings}
                className="w-10 h-10 flex items-center justify-center rounded-xl text-[#929AA8] hover:text-[#F2F0EC] transition-colors"
              >
                <Settings className="w-[18px] h-[18px]" />
              </NavLink>
              {firebaseUser ? (
                <NavLink
                  to="/profile"
                  aria-label={labels.profile}
                  className="w-9 h-9 rounded-full bg-[#131926] border border-white/15 flex items-center justify-center text-xs font-medium text-[#F2F0EC] overflow-hidden shrink-0"
                >
                  {profile?.photoURL ? (
                    <img
                      src={resolveAvatarUrl(profile.photoURL)}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (profile?.displayName?.[0] ?? 'C').toUpperCase()
                  )}
                </NavLink>
              ) : (
                <NavLink
                  to="/login"
                  className="text-[13px] font-medium text-[#4092FF] hover:text-[#6BB0FF] whitespace-nowrap min-h-[40px] inline-flex items-center"
                >
                  {labels.login}
                </NavLink>
              )}
            </div>
          </div>
        </header>

        {!isOnline && (
          <div className="bg-[#1B160C] border-b border-[#E0B354]/25 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 py-2 text-xs text-[#E8C97F] flex items-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>{labels.offlineBanner}</span>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1280px] mx-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 lg:px-10 pt-5 sm:pt-7 lg:py-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-6 min-w-0">
          <div key={location.pathname} className="ch-page-enter">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Floating Liquid-Glass Tab Bar (hidden on desktop) */}
      <MobileLiquidTabBar
        labels={{
          home: labels.navShortHome,
          play: labels.navShortPlay,
          community: labels.navShortCommunity,
          rank: labels.navShortRank,
          history: labels.navShortHistory,
          profile: labels.navShortProfile,
        }}
        communityBadge={communityBadge}
      />

      {/* Subtle Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] lg:bottom-6 right-[max(1rem,env(safe-area-inset-right))] z-50 max-w-[calc(100vw-2rem)] sm:max-w-sm rounded-[6px] px-4 py-3 text-[13px] border bg-[#0C1018]/95 backdrop-blur-md shadow-2xl ${
            toast.type === 'success'
              ? 'border-[#34D399]/35 text-[#A7F3D0]'
              : toast.type === 'error'
              ? 'border-[#F06A6A]/35 text-[#FCA5A5]'
              : 'border-white/15 text-[#E5E7EB]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};
