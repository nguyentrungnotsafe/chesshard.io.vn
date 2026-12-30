import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  X,
} from 'lucide-react';
import { ChessHardLogo } from '../components/ChessHardLogo';
import { useApp } from '../context/AppContext';
import { isUsernameAvailable } from '../services/database';
import heroArenaImg from '../assets/images/chesshard_hero_arena_1798109950376.jpg';

interface AuthPageProps {
  mode: 'login' | 'register';
}

export const AuthPage: React.FC<AuthPageProps> = ({ mode }) => {
  const { firebaseUser, loginWithGoogle, loginWithEmail, registerWithEmail, resetPassword, showToast } = useApp();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState('');

  useEffect(() => {
    if (firebaseUser) {
      navigate('/', { replace: true });
    }
  }, [firebaseUser, navigate]);

  useEffect(() => {
    setError('');
  }, [mode]);

  useEffect(() => {
    if (mode !== 'register') return;
    const clean = username.trim();
    if (!clean) {
      setUsernameStatus('idle');
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(clean)) {
      setUsernameStatus('invalid');
      return;
    }
    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const ok = await isUsernameAvailable(clean);
        if (!cancelled) setUsernameStatus(ok ? 'available' : 'taken');
      } catch {
        if (!cancelled) setUsernameStatus('idle');
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !email.includes('@')) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (password.length < 6) {
      setError('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }

    if (mode === 'register') {
      if (!/^[a-zA-Z0-9_]{3,24}$/.test(username.trim())) {
        setError('Tên người dùng chỉ gồm chữ cái, số, dấu gạch dưới (3–24 ký tự).');
        return;
      }
      if (usernameStatus === 'taken') {
        setError('Tên người dùng này đã được sử dụng.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Mật khẩu xác nhận không khớp.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password, rememberMe);
      } else {
        await registerWithEmail({ username, email, password });
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xác thực. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleBusy(true);
    try {
      await loginWithGoogle();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng nhập bằng Google.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    if (!resetEmail.trim() || !resetEmail.includes('@')) {
      setResetError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    setResetBusy(true);
    try {
      await resetPassword(resetEmail);
      setResetSent(true);
      showToast('Đã gửi email đặt lại mật khẩu.', 'success');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Không thể gửi email đặt lại mật khẩu.');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] lg:h-dvh lg:overflow-hidden bg-[#06080D] text-[#F2F0EC] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Atmospheric Art Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden border-r border-white/[0.08] bg-[#070A10]">
        <img
          src={heroArenaImg}
          alt="Đấu trường cờ vua ChessHard"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-52"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,8,13,0.42) 0%, rgba(6,8,13,0.66) 52%, rgba(6,8,13,0.95) 100%)',
          }}
        />
        <div className="relative z-10 flex flex-col justify-between p-8 xl:p-11 w-full h-full">
          <Link to="/" className="w-fit">
            <ChessHardLogo size={34} />
          </Link>
          <div className="space-y-3.5 max-w-lg">
            <div className="flex items-center gap-3">
              <span className="w-8 h-px bg-[#CBB47E]/75" />
              <p className="text-[11px] uppercase tracking-[0.26em] text-[#CBB47E]">
                Think Deeper · Play Harder
              </p>
            </div>
            <h1 className="font-display text-[clamp(1.85rem,3vw,2.75rem)] font-semibold leading-[1.1] text-[#F2F0EC] text-balance">
              Nơi hội tụ của những kỳ thủ{' '}
              <span className="text-[#DDE9FA]">điềm tĩnh và sắc bén</span>
            </h1>
            <p className="text-[13.5px] text-[#B0B7C3] leading-[1.6] max-w-md">
              Lưu giữ trọn vẹn biên bản thi đấu, phân tích từng nước đi với Stockfish 19 và chinh phục cấp độ thử thách 4000+.
            </p>
          </div>
        </div>
      </div>

      {/* Right Entry Panel */}
      <div className="lg:col-span-6 lg:h-dvh lg:overflow-y-auto ch-scroll flex flex-col justify-center items-center px-6 py-6 lg:px-10 lg:py-4">
        <div className="w-full max-w-[420px] space-y-3.5 lg:space-y-3">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-[13px] text-[#848E9E] hover:text-[#F2F0EC] min-h-[34px] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Về trang chủ
            </Link>
            <div className="lg:hidden">
              <ChessHardLogo size={30} compact />
            </div>
          </div>

          <div className="space-y-1">
            <h2 className="font-display text-3xl lg:text-[32px] font-semibold text-[#F2F0EC] leading-tight">
              {mode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}
            </h2>
            <p className="text-[13px] text-[#848E9E] leading-snug">
              {mode === 'login'
                ? 'Đồng bộ biên bản ván đấu, thứ hạng ELO và cài đặt cá nhân trên mọi thiết bị.'
                : 'Tạo tài khoản miễn phí để đồng bộ ván đấu, thứ hạng và giao lưu cộng đồng.'}
            </p>
          </div>

          {/* Underlined Mode Tabs */}
          <div className="flex items-center gap-6 border-b border-white/[0.08]">
            <Link
              to="/login"
              className={`pb-2 text-[13px] font-medium border-b-2 -mb-px transition-colors ${
                mode === 'login'
                  ? 'border-[#4092FF] text-[#F2F0EC]'
                  : 'border-transparent text-[#7D8696] hover:text-[#D8DCE3]'
              }`}
            >
              Đăng nhập
            </Link>
            <Link
              to="/register"
              className={`pb-2 text-[13px] font-medium border-b-2 -mb-px transition-colors ${
                mode === 'register'
                  ? 'border-[#4092FF] text-[#F2F0EC]'
                  : 'border-transparent text-[#7D8696] hover:text-[#D8DCE3]'
              }`}
            >
              Đăng ký
            </Link>
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleBusy || submitting}
            className="ch-btn-ghost w-full rounded-[6px] py-2.5 px-4 text-[13.5px] font-medium flex items-center justify-center gap-3 min-h-[42px] disabled:opacity-50"
          >
            {googleBusy ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#4092FF]" />
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            )}
            Tiếp tục với Google
          </button>

          {typeof navigator !== 'undefined' &&
            (/\bwv\b/.test(navigator.userAgent) || /\bChessHardDesktop\b/.test(navigator.userAgent)) && (
              <p className="text-[11px] text-[#8E97A6] text-center leading-relaxed -mt-1">
                {/\bChessHardDesktop\b/.test(navigator.userAgent)
                  ? 'Trên ứng dụng Windows, nếu Google chặn cửa sổ đăng nhập, hãy dùng Email & mật khẩu (hoặc cài mật khẩu cho tài khoản Google tại mục Hồ sơ trên trình duyệt).'
                  : 'Trong ứng dụng Android toàn màn hình, hãy đăng nhập bằng Email & mật khẩu (hoặc cài mật khẩu cho tài khoản Google tại mục Hồ sơ trên trình duyệt).'}
              </p>
            )}

          <div className="flex items-center gap-4">
            <div className="h-px flex-1 bg-white/[0.08]" />
            <span className="text-[11px] uppercase tracking-[0.18em] text-[#626B7A]">
              hoặc email
            </span>
            <div className="h-px flex-1 bg-white/[0.08]" />
          </div>

          {error && (
            <div className="rounded-[6px] bg-[#241013] border border-[#D67878]/35 px-3.5 py-2.5 flex items-start gap-2.5 text-[12px] text-[#EBA3A3] leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <div className="space-y-1">
                <label
                  htmlFor="auth-username"
                  className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696]"
                >
                  Tên kỳ thủ
                </label>
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="vd: ky_thu_vn"
                  className="ch-input-minimal w-full py-2 text-[14px] min-h-[40px]"
                />
                {usernameStatus === 'checking' && (
                  <p className="text-[11.5px] text-[#7D8696] pt-1">Đang kiểm tra...</p>
                )}
                {usernameStatus === 'available' && (
                  <p className="text-[11.5px] text-[#78C299] flex items-center gap-1 pt-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Tên khả dụng.
                  </p>
                )}
                {usernameStatus === 'taken' && (
                  <p className="text-[11.5px] text-[#D67878] pt-1">Tên này đã được sử dụng.</p>
                )}
                {usernameStatus === 'invalid' && (
                  <p className="text-[11.5px] text-[#CBB47E] pt-1">
                    3–24 ký tự, chỉ gồm chữ cái, số hoặc dấu gạch dưới.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="auth-email"
                className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696]"
              >
                Địa chỉ email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                className="ch-input-minimal w-full py-2 text-[14px] min-h-[40px]"
              />
            </div>

            <div className={mode === 'register' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-1'}>
              <div className="space-y-1">
                <label
                  htmlFor="auth-password"
                  className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696]"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    className="ch-input-minimal w-full py-2 pr-10 text-[14px] min-h-[40px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-0 top-1/2 -translate-y-1/2 p-2 text-[#6E7786] hover:text-[#F2F0EC] min-w-[36px] min-h-[36px] flex items-center justify-center"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div className="space-y-1">
                  <label
                    htmlFor="auth-confirm"
                    className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696]"
                  >
                    Xác nhận mật khẩu
                  </label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu"
                    className="ch-input-minimal w-full py-2 text-[14px] min-h-[40px]"
                  />
                </div>
              )}
            </div>

            {mode === 'login' && (
              <div className="flex items-center justify-between text-[12.5px] pt-1">
                <label className="flex items-center gap-2 text-[#848E9E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#1D72F3]"
                  />
                  Ghi nhớ đăng nhập
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetSent(false);
                    setResetError('');
                    setShowResetModal(true);
                  }}
                  className="text-[#6BB0FF] hover:text-[#98C8FF] transition-colors"
                >
                  Quên mật khẩu?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || googleBusy}
              className="ch-btn-primary w-full rounded-[6px] py-2.5 text-[13.5px] font-semibold tracking-[0.02em] flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-50 mt-1"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
            </button>
          </form>

          <p className="text-[11px] text-[#626B7A] leading-relaxed text-center">
            Thông tin tài khoản của bạn được bảo mật và chỉ dùng để đồng bộ trên ChessHard.
          </p>
        </div>
      </div>

      {/* Password Reset Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Đặt lại mật khẩu"
        >
          <div className="bg-[#0A0E16] border border-white/[0.12] rounded-[8px] w-full max-w-md p-7 relative space-y-5">
            <button
              type="button"
              onClick={() => setShowResetModal(false)}
              aria-label="Đóng"
              className="absolute right-4 top-4 p-2 text-[#7D8696] hover:text-[#F2F0EC]"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="font-display text-2xl font-semibold text-[#F2F0EC]">Đặt lại mật khẩu</h3>
            {resetSent ? (
              <div className="space-y-5">
                <p className="text-[13.5px] text-[#78C299] leading-relaxed">
                  Liên kết đặt lại mật khẩu đã được gửi đến <strong>{resetEmail}</strong>. Vui lòng kiểm tra hộp thư đến hoặc thư rác.
                </p>
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="ch-btn-primary w-full rounded-[6px] py-3 text-[13px] font-semibold min-h-[44px]"
                >
                  Đóng
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-5">
                <p className="text-[13px] text-[#848E9E]">
                  Nhập địa chỉ email đã đăng ký để nhận liên kết khởi tạo mật khẩu mới.
                </p>
                {resetError && <p className="text-[12.5px] text-[#D67878]">{resetError}</p>}
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="ban@example.com"
                  className="ch-input-minimal w-full py-2.5 text-[14px] min-h-[44px]"
                />
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="ch-btn-primary w-full rounded-[6px] py-3 text-[13px] font-semibold min-h-[44px] disabled:opacity-50"
                >
                  {resetBusy ? 'Đang gửi...' : 'Gửi liên kết đặt lại'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
