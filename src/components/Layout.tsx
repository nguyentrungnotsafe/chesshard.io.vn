import React from 'react';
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
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../utils/i18n';
import { ChessHardLogo } from './ChessHardLogo';
import { PWAInstallButton } from './PWAInstallButton';

export const Layout: React.FC = () => {
  const { firebaseUser, profile, settings, isOnline, toast, logout } = useApp();
  const labels = t(settings.language);
  const navigate = useNavigate();
  const location = useLocation();

  const primaryNav = [
    { to: '/', label: labels.home, icon: Home, end: true },
    { to: '/play', label: labels.playNow, icon: Play, end: true },
    { to: '/play/ai', label: labels.playAI, icon: Bot },
    { to: '/coach-trung', label: labels.coachTrung, icon: GraduationCap },
    { to: '/play/online', label: labels.playOnline, icon: Swords },
  ];

  const clubNav = [
    { to: '/leaderboard', label: labels.leaderboard, icon: Trophy },
    { to: '/history', label: labels.history, icon: History },
    { to: '/analysis', label: labels.analysis, icon: BarChart3 },
  ];

  const accountNav = [
    { to: '/profile', label: labels.profile, icon: User },
    { to: '/settings', label: labels.settings, icon: Settings },
  ];

  const mobileItems = [
    { to: '/', label: labels.navShortHome, icon: Home, end: true },
    { to: '/play', label: labels.navShortPlay, icon: Play, end: true },
    { to: '/leaderboard', label: labels.navShortRank, icon: Trophy },
    { to: '/history', label: labels.navShortHistory, icon: History },
    { to: '/profile', label: labels.navShortProfile, icon: User },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderNavItem = (item: { to: string; label: string; icon: React.ComponentType<{ className?: string }>; end?: boolean }) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        className={({ isActive }) =>
          `group relative flex items-center gap-3 px-3 py-2 text-[13.5px] transition-colors whitespace-nowrap min-h-[40px] ${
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
            <span className="truncate">{item.label}</span>
          </>
        )}
      </NavLink>
    );
  };

  return (
    <div className="min-h-screen flex bg-[var(--ch-bg-main)] text-[var(--ch-text-light)]">
      {/* Desktop tailored left rail */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-[248px] lg:fixed lg:inset-y-0 lg:left-0 bg-[var(--ch-bg-nav)] border-r border-[var(--ch-border)] z-30"
        aria-label="Điều hướng chính"
      >
        <div className="px-6 pt-7 pb-6 border-b border-[var(--ch-border)]">
          <NavLink to="/" className="inline-block focus-visible:outline-none">
            <ChessHardLogo size={32} />
          </NavLink>
          <p className="text-[11px] text-[#6E7787] mt-3 tracking-[0.06em]">
            Think Deeper. Play Harder.
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto ch-scroll px-4 py-6 space-y-7">
          <div className="space-y-0.5">{primaryNav.map(renderNavItem)}</div>

          <div className="space-y-1 pt-5 border-t border-[var(--ch-border)]">
            <p className="px-3 pb-1 text-[11px] text-[#5D6675] tracking-[0.04em]">Câu lạc bộ</p>
            {clubNav.map(renderNavItem)}
          </div>

          <div className="space-y-1 pt-5 border-t border-[var(--ch-border)]">
            <p className="px-3 pb-1 text-[11px] text-[#5D6675] tracking-[0.04em]">Tài khoản</p>
            {accountNav.map(renderNavItem)}
          </div>
        </nav>

        <div className="px-5 py-5 border-t border-[var(--ch-border)] space-y-3">
          <PWAInstallButton fullWidth />

          {firebaseUser ? (
            <div className="flex items-center gap-3 pt-1">
              <div className="w-8 h-8 rounded-full bg-[#131926] border border-white/10 flex items-center justify-center text-xs font-medium text-[#F2F0EC] overflow-hidden shrink-0">
                {profile?.photoURL ? (
                  <img
                    src={profile.photoURL}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (profile?.displayName?.[0] ?? firebaseUser.email?.[0] ?? 'C').toUpperCase()
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-[#F2F0EC] truncate">
                  {profile?.displayName ?? 'Kỳ thủ'}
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
        {/* Refined mobile top bar */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-[var(--ch-bg-nav)]/95 backdrop-blur-md border-b border-[var(--ch-border)] pt-safe">
          <NavLink to="/" aria-label="ChessHard Trang chủ">
            <ChessHardLogo size={26} compact />
          </NavLink>
          <div className="flex items-center gap-3">
            <NavLink
              to="/settings"
              aria-label={labels.settings}
              className="w-9 h-9 flex items-center justify-center text-[#929AA8] hover:text-[#F2F0EC] transition-colors"
            >
              <Settings className="w-[18px] h-[18px]" />
            </NavLink>
            {firebaseUser ? (
              <NavLink
                to="/profile"
                aria-label={labels.profile}
                className="w-8 h-8 rounded-full bg-[#131926] border border-white/15 flex items-center justify-center text-xs font-medium text-[#F2F0EC] overflow-hidden"
              >
                {profile?.photoURL ? (
                  <img
                    src={profile.photoURL}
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
                className="text-[13px] font-medium text-[#4092FF] hover:text-[#6BB0FF] whitespace-nowrap"
              >
                {labels.login}
              </NavLink>
            )}
          </div>
        </header>

        {!isOnline && (
          <div className="bg-[#1B160C] border-b border-[#E0B354]/25 px-4 sm:px-8 py-2 text-xs text-[#E8C97F] flex items-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>{labels.offlineBanner}</span>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 lg:px-12 py-6 sm:py-9 pb-24 lg:pb-12 min-w-0">
          <div key={location.pathname} className="ch-page-enter">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--ch-bg-nav)]/95 backdrop-blur-md border-t border-[var(--ch-border)] pb-safe"
        aria-label="Điều hướng di động"
      >
        <div className="grid grid-cols-5 h-15">
          {mobileItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-1 min-h-[44px] text-[10.5px] tracking-[0.01em] transition-colors ${
                    isActive ? 'text-[#F2F0EC] font-medium' : 'text-[#737C8C] hover:text-[#CBD5E1]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span className="absolute top-0 inset-x-5 h-[1.5px] bg-[#4092FF]" aria-hidden="true" />
                    )}
                    <Icon className={`w-[18px] h-[18px] ${isActive ? 'text-[#4092FF]' : ''}`} />
                    <span className="truncate max-w-[64px]">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Subtle Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 lg:bottom-6 right-5 z-50 max-w-sm rounded-[6px] px-4 py-3 text-[13px] border bg-[#0C1018]/95 backdrop-blur-md shadow-2xl ${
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
