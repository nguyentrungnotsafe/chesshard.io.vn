import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Flame,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  MailCheck,
  MailWarning,
  RefreshCw,
  Save,
  Shield,
  Star,
  Target,
  Trash2,
  Trophy,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import type { AchievementDef, RatingHistoryPoint } from '../types/chess';
import { ACHIEVEMENTS } from '../utils/constants';
import {
  AVATAR_OUTPUT_SIZE,
  AVATAR_PRESETS,
  COUNTRY_OPTIONS,
  compressAvatarFile,
  estimateDataUrlBytes,
  formatByteSizeKb,
  getCountryFlag,
  getCountryLabel,
  getRegionLabel,
  isAvatarDataUrl,
  isSafePhotoUrl,
  isVietnamCountry,
  normalizeCountryCode,
  resolveAvatarUrl,
} from '../utils/country';
import { fetchRatingHistory, isUsernameAvailable } from '../services/database';

type RangeFilter = '7d' | '30d' | '90d' | 'all';

function AchievementIcon({ icon, unlocked }: { icon: AchievementDef['icon']; unlocked: boolean }) {
  const cls = `w-5 h-5 ${unlocked ? 'text-[#00B7FF]' : 'text-[#475569]'}`;
  switch (icon) {
    case 'trophy':
      return <Trophy className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    case 'shield':
      return <Shield className={cls} />;
    case 'zap':
      return <Zap className={cls} />;
    case 'target':
      return <Target className={cls} />;
    case 'award':
      return <Award className={cls} />;
    default:
      return <Star className={cls} />;
  }
}

export const ProfilePage: React.FC = () => {
  const {
    firebaseUser,
    profile,
    games,
    hasPasswordProvider,
    isEmailVerified,
    updateUserProfile,
    setAccountPassword,
    changeAccountPassword,
    sendVerificationEmail,
    refreshEmailVerification,
    deleteCurrentAccount,
    showToast,
  } = useApp();
  const navigate = useNavigate();

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [usernameStatus, setUsernameStatus] = useState<{
    state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid';
    message: string;
  }>({ state: 'idle', message: '' });
  const [country, setCountry] = useState(normalizeCountryCode(profile?.country));
  const [photoURL, setPhotoURL] = useState(profile?.photoURL ?? '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarUploadInfo, setAvatarUploadInfo] = useState<string | null>(null);
  const [avatarUploadError, setAvatarUploadError] = useState<string | null>(null);
  const [headerAvatarFailed, setHeaderAvatarFailed] = useState(false);
  const [previewAvatarFailed, setPreviewAvatarFailed] = useState(false);
  const [isPublic, setIsPublic] = useState(profile?.isPublic ?? true);
  const [saving, setSaving] = useState(false);

  const [verifyCooldown, setVerifyCooldown] = useState(0);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [range, setRange] = useState<RangeFilter>('all');
  const [ratingHistory, setRatingHistory] = useState<RatingHistoryPoint[]>([]);

  React.useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setUsername(profile.username);
      setCountry(normalizeCountryCode(profile.country));
      setPhotoURL(profile.photoURL);
      setAvatarUploadInfo(null);
      setAvatarUploadError(null);
      setIsPublic(profile.isPublic);
      setHeaderAvatarFailed(false);
      fetchRatingHistory(profile.uid).then(setRatingHistory).catch(() => {});
    }
  }, [profile]);

  React.useEffect(() => {
    setPreviewAvatarFailed(false);
  }, [photoURL]);

  React.useEffect(() => {
    if (verifyCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setVerifyCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verifyCooldown]);

  const filteredGames = useMemo(() => {
    if (range === 'all') return games;
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    const cutoff = Date.now() - days * 86400 * 1000;
    return games.filter((g) => g.createdAt >= cutoff);
  }, [games, range]);

  const stats = useMemo(() => {
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let whiteWins = 0;
    let whiteGames = 0;
    let blackWins = 0;
    let blackGames = 0;
    const byCategory: Record<string, { label: string; wins: number; draws: number; losses: number }> = {
      bullet: { label: 'Bullet', wins: 0, draws: 0, losses: 0 },
      blitz: { label: 'Blitz', wins: 0, draws: 0, losses: 0 },
      rapid: { label: 'Rapid', wins: 0, draws: 0, losses: 0 },
      classical: { label: 'Classical', wins: 0, draws: 0, losses: 0 },
    };

    for (const g of filteredGames) {
      const won =
        (g.userColor === 'w' && g.result === 'white_win') ||
        (g.userColor === 'b' && g.result === 'black_win');
      const drew = g.result === 'draw';
      if (won) wins += 1;
      else if (drew) draws += 1;
      else losses += 1;

      if (g.userColor === 'w') {
        whiteGames += 1;
        if (won) whiteWins += 1;
      } else {
        blackGames += 1;
        if (won) blackWins += 1;
      }

      if (byCategory[g.category]) {
        if (won) byCategory[g.category].wins += 1;
        else if (drew) byCategory[g.category].draws += 1;
        else byCategory[g.category].losses += 1;
      }
    }

    const total = filteredGames.length;
    const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
    return {
      total,
      wins,
      draws,
      losses,
      winRate,
      whiteWinRate: whiteGames > 0 ? Math.round((whiteWins / whiteGames) * 100) : 0,
      blackWinRate: blackGames > 0 ? Math.round((blackWins / blackGames) * 100) : 0,
      whiteGames,
      blackGames,
      categoryChart: Object.values(byCategory),
    };
  }, [filteredGames]);

  const achievementProgress = useMemo(() => {
    const totalWins = Math.max(
      profile?.wins ?? 0,
      games.filter(
        (g) =>
          (g.userColor === 'w' && g.result === 'white_win') ||
          (g.userColor === 'b' && g.result === 'black_win'),
      ).length,
    );
    const bestStreak = profile?.bestStreak ?? 0;
    const highestElo = profile?.highestRating ?? profile?.rating ?? 1200;
    const strongestAi = Math.max(
      profile?.strongestAiDefeated ?? 0,
      ...games
        .filter(
          (g) =>
            g.mode === 'ai' &&
            g.aiLevel &&
            ((g.userColor === 'w' && g.result === 'white_win') ||
              (g.userColor === 'b' && g.result === 'black_win')),
        )
        .map((g) => g.aiLevel ?? 0),
    );

    return ACHIEVEMENTS.map((a) => {
      let current = 0;
      let unlocked = false;
      if (a.category === 'games') {
        current = totalWins;
        unlocked = totalWins >= a.target;
      } else if (a.category === 'streak') {
        current = bestStreak;
        unlocked = bestStreak >= a.target;
      } else if (a.category === 'elo') {
        current = highestElo;
        unlocked = highestElo >= a.target;
      } else if (a.category === 'ai') {
        current = strongestAi;
        unlocked = strongestAi >= a.target;
      } else {
        current = 0;
        unlocked = false;
      }
      const pct = a.category === 'rank' ? 0 : Math.min(100, Math.round((current / a.target) * 100));
      return { def: a, current, unlocked, pct };
    });
  }, [games, profile]);

  const chartRatingData = useMemo(() => {
    if (ratingHistory.length === 0) return [];
    const cutoff =
      range === 'all'
        ? 0
        : Date.now() - (range === '7d' ? 7 : range === '30d' ? 30 : 90) * 86400 * 1000;
    return ratingHistory
      .filter((pt) => pt.createdAt >= cutoff)
      .map((pt, i) => ({
        label: new Date(pt.createdAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) || `#${i + 1}`,
        rating: pt.rating,
      }));
  }, [range, ratingHistory]);

  const handleCheckUsername = async () => {
    const clean = username.trim();
    if (!profile) return;
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(clean)) {
      setUsernameStatus({
        state: 'invalid',
        message: 'Chỉ dùng chữ cái không dấu, số và dấu gạch dưới (3–24 ký tự).',
      });
      return;
    }
    if (clean.toLowerCase() === profile.username.toLowerCase()) {
      setUsernameStatus({ state: 'available', message: 'Đây là tên người dùng hiện tại của bạn.' });
      return;
    }
    setUsernameStatus({ state: 'checking', message: 'Đang kiểm tra...' });
    try {
      const available = await isUsernameAvailable(clean);
      setUsernameStatus(
        available
          ? { state: 'available', message: `Tên @${clean} có thể sử dụng.` }
          : { state: 'taken', message: `Tên @${clean} đã có người dùng.` },
      );
    } catch {
      setUsernameStatus({ state: 'idle', message: 'Không thể kiểm tra lúc này, thử lưu để xác nhận.' });
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    setAvatarUploadError(null);
    setAvatarUploadInfo(null);
    setUploadingAvatar(true);
    try {
      const result = await compressAvatarFile(file);
      setPhotoURL(result.dataUrl);
      setPreviewAvatarFailed(false);
      setAvatarUploadInfo(
        `${AVATAR_OUTPUT_SIZE}×${AVATAR_OUTPUT_SIZE} · ~${formatByteSizeKb(result.byteSize)} (${result.format.toUpperCase()})`,
      );
    } catch (err) {
      setAvatarUploadError(err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSendVerification = async () => {
    if (verifyCooldown > 0 || sendingVerify) return;
    setVerifyFeedback(null);
    setSendingVerify(true);
    try {
      await sendVerificationEmail();
      setVerifyCooldown(60);
      setVerifyFeedback({
        type: 'info',
        message: 'Đã gửi email xác thực. Hãy kiểm tra hộp thư đến (và thư rác / Spam), sau đó nhấn "Kiểm tra lại".',
      });
    } catch (err) {
      setVerifyFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể gửi email xác thực.',
      });
    } finally {
      setSendingVerify(false);
    }
  };

  const handleCheckVerification = async () => {
    if (checkingVerify) return;
    setVerifyFeedback(null);
    setCheckingVerify(true);
    try {
      const verified = await refreshEmailVerification();
      setVerifyFeedback(
        verified
          ? { type: 'success', message: 'Email của bạn đã được xác thực thành công!' }
          : {
              type: 'info',
              message: 'Email vẫn chưa được xác thực. Hãy mở liên kết trong email rồi nhấn kiểm tra lại.',
            },
      );
    } catch (err) {
      setVerifyFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể kiểm tra trạng thái xác thực.',
      });
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    const cleanDisplayName = displayName.trim();
    const cleanUsername = username.trim();
    const cleanPhotoURL = photoURL.trim();

    if (!cleanDisplayName) {
      showToast('Tên hiển thị không được để trống.', 'error');
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUsername)) {
      showToast('Tên người dùng chỉ gồm chữ cái không dấu, số và dấu gạch dưới (3–24 ký tự).', 'error');
      return;
    }
    if (!isSafePhotoUrl(cleanPhotoURL)) {
      showToast('Ảnh đại diện không hợp lệ. Vui lòng chọn ảnh từ máy, ảnh mẫu hoặc URL http/https.', 'error');
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile({
        username: cleanUsername,
        displayName: cleanDisplayName,
        country: normalizeCountryCode(country),
        photoURL: cleanPhotoURL,
        isPublic,
      });
      setUsernameStatus({ state: 'idle', message: '' });
      setAvatarUploadError(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu hồ sơ.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'error', message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'error', message: 'Mật khẩu xác nhận không khớp.' });
      return;
    }

    setPasswordSaving(true);
    try {
      if (hasPasswordProvider) {
        await changeAccountPassword(currentPassword, newPassword);
        setPasswordFeedback({ type: 'success', message: 'Đã đổi mật khẩu thành công.' });
      } else {
        await setAccountPassword(newPassword);
        setPasswordFeedback({
          type: 'success',
          message: 'Đã cài đặt mật khẩu! Từ giờ bạn có thể đăng nhập bằng Email và mật khẩu.',
        });
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể cập nhật mật khẩu.',
      });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteCurrentAccount();
      navigate('/');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Để xóa tài khoản, vui lòng đăng nhập lại gần đây rồi thử lại.',
        'error',
      );
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (!firebaseUser || !profile) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-5">
        <User className="w-8 h-8 text-[#6BB0FF] mx-auto" strokeWidth={1.5} />
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F2F0EC]">
          Hồ sơ kỳ thủ
        </h1>
        <p className="text-[14px] text-[#848E9E] leading-relaxed">
          Đăng nhập để đồng bộ hồ sơ, biên bản thi đấu, thống kê ELO và mở khóa các danh hiệu trên mọi thiết bị.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
          <Link
            to="/login"
            className="ch-btn-primary rounded-[6px] px-7 py-3 text-[13.5px] font-semibold min-h-[46px] flex items-center"
          >
            Đăng nhập
          </Link>
          <Link
            to="/register"
            className="ch-btn-ghost rounded-[6px] px-7 py-3 text-[13.5px] font-medium min-h-[46px] flex items-center"
          >
            Tạo tài khoản
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="pb-8 border-b border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
        <div className="flex items-center gap-5">
          {profile.photoURL && !headerAvatarFailed ? (
            <img
              src={resolveAvatarUrl(profile.photoURL)}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              onError={() => setHeaderAvatarFailed(true)}
              className="w-16 h-16 rounded-[10px] object-cover border border-white/[0.12] bg-[#0A0E16]"
            />
          ) : (
            <div className="w-16 h-16 rounded-[10px] bg-[#0A0E16] border border-[#CBB47E]/40 flex items-center justify-center font-display text-3xl font-semibold text-[#F2F0EC]">
              {(profile.displayName || profile.username).charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#CBB47E]">Hồ sơ kỳ thủ</p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F2F0EC] leading-tight mt-0.5 flex items-center gap-2.5 flex-wrap">
              <span>{profile.displayName}</span>
              <span
                className="text-2xl sm:text-3xl leading-none"
                title={`${getCountryLabel(profile.country)} (${getRegionLabel(profile.country)})`}
              >
                {getCountryFlag(profile.country)}
              </span>
            </h1>
            <p className="text-[13px] text-[#7D8696] mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>@{profile.username}</span>
              <span>·</span>
              <span className={isVietnamCountry(profile.country) ? 'text-[#E6E4DF]' : 'text-[#8EC5FF]'}>
                {getCountryFlag(profile.country)} {getCountryLabel(profile.country)}
                {!isVietnamCountry(profile.country) ? ' (Nước ngoài)' : ''}
              </span>
              <span>·</span>
              <span>Gia nhập {new Date(profile.createdAt).toLocaleDateString('vi-VN')}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-8 tabular-nums">
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#6E7786]">ELO hiện tại</p>
            <p className="font-display text-3xl font-semibold text-[#6BB0FF] mt-1">{profile.rating}</p>
          </div>
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#6E7786]">Cao nhất</p>
            <p className="font-display text-3xl font-semibold text-[#F2F0EC] mt-1">
              {profile.highestRating}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#6E7786]">AI cao nhất</p>
            <p className="font-display text-3xl font-semibold text-[#F2F0EC] mt-1">
              {profile.strongestAiDefeated > 0 ? `Lv.${profile.strongestAiDefeated}` : '—'}
            </p>
          </div>
        </div>
      </div>

      {!isEmailVerified && Boolean(firebaseUser.email) && (
        <div className="rounded-[6px] bg-[#1E1910] border border-[#CBB47E]/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-[#E4D1A1]">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <MailWarning className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Email <span className="font-semibold text-[#F6E8C3] break-all">{firebaseUser.email}</span> chưa được xác thực. Vui lòng kiểm tra hộp thư đến hoặc thư rác.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSendVerification}
              disabled={sendingVerify || verifyCooldown > 0}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-[#CBB47E]/20 hover:bg-[#CBB47E]/30 border border-[#CBB47E]/40 text-[#F6E8C3] whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {sendingVerify
                ? 'Đang gửi...'
                : verifyCooldown > 0
                ? `Gửi lại (${verifyCooldown}s)`
                : 'Gửi email'}
            </button>
            <button
              type="button"
              onClick={handleCheckVerification}
              disabled={checkingVerify}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-[#F2F0EC] whitespace-nowrap cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3 h-3 ${checkingVerify ? 'animate-spin' : ''}`} />
              Kiểm tra lại
            </button>
          </div>
        </div>
      )}

      {/* Time filter + Stats */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08]">
          <h2 className="font-display text-2xl font-semibold text-[#F2F0EC] pb-3">
            Thống kê hiệu suất
          </h2>
          <div className="flex items-center gap-6 -mb-px">
            {(
              [
                ['7d', '7 ngày'],
                ['30d', '30 ngày'],
                ['90d', '90 ngày'],
                ['all', 'Tất cả'],
              ] as [RangeFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRange(id)}
                className={`pb-3 text-[13px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                  range === id
                    ? 'border-[#4092FF] text-[#F2F0EC]'
                    : 'border-transparent text-[#7D8696] hover:text-[#D8DCE3]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="ch-card p-4">
            <p className="text-xs text-[#94A3B8]">Tổng ván đã lưu</p>
            <p className="text-2xl font-bold text-[#F8FAFC] tabular-nums mt-1">{stats.total}</p>
          </div>
          <div className="ch-card p-4">
            <p className="text-xs text-[#94A3B8]">Tỷ lệ thắng</p>
            <p className="text-2xl font-bold text-[#22C55E] tabular-nums mt-1">{stats.winRate}%</p>
          </div>
          <div className="ch-card p-4">
            <p className="text-xs text-[#94A3B8]">Thắng / Hòa / Thua</p>
            <p className="text-xl font-bold text-[#F8FAFC] tabular-nums mt-1">
              {stats.wins} / {stats.draws} / {stats.losses}
            </p>
          </div>
          <div className="ch-card p-4">
            <p className="text-xs text-[#94A3B8]">Trắng / Đen thắng</p>
            <p className="text-xl font-bold text-[#F8FAFC] tabular-nums mt-1">
              {stats.whiteWinRate}% / {stats.blackWinRate}%
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="ch-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#F8FAFC]">Biểu đồ biến động ELO</h3>
            {chartRatingData.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-xs text-[#64748B] bg-[#0B1120] border border-[#1E293B] rounded-xl text-center px-4">
                Chưa có dữ liệu ELO xếp hạng. Hoàn thành các ván đấu trực tuyến xếp hạng để xem tiến trình.
              </div>
            ) : (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartRatingData}>
                    <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <YAxis domain={['auto', 'auto']} tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#101827', borderColor: '#1E293B', borderRadius: 10 }}
                    />
                    <Line type="monotone" dataKey="rating" stroke="#168BFF" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="ch-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#F8FAFC]">Kết quả theo thể thức</h3>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.categoryChart}>
                  <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#101827', borderColor: '#1E293B', borderRadius: 10 }}
                  />
                  <Bar dataKey="wins" name="Thắng" fill="#22C55E" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="draws" name="Hòa" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="losses" name="Thua" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Achievements */}
      <div className="ch-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#F8FAFC]">Thành tựu ({achievementProgress.filter((x) => x.unlocked).length}/{ACHIEVEMENTS.length})</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {achievementProgress.map(({ def, current, unlocked, pct }) => (
            <div
              key={def.id}
              className={`rounded-xl border p-4 space-y-2.5 ${
                unlocked
                  ? 'bg-[#0066FF]/10 border-[#168BFF]/50'
                  : 'bg-[#0B1120] border-[#1E293B]'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#101827] border border-[#1E293B] flex items-center justify-center shrink-0">
                  <AchievementIcon icon={def.icon} unlocked={unlocked} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                    <span className="truncate">{def.titleVi}</span>
                    {unlocked ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                    ) : (
                      <Lock className="w-3 h-3 text-[#64748B] shrink-0" />
                    )}
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-0.5">{def.descVi}</p>
                </div>
              </div>
              {def.category !== 'rank' && (
                <div className="space-y-1">
                  <div className="h-1.5 rounded-full bg-[#1E293B] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#168BFF] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    {Math.min(current, def.target)} / {def.target}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Edit Profile & Account Security */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-4 items-start">
        <form onSubmit={handleSave} className="ch-card p-5 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#F8FAFC]">Chỉnh sửa hồ sơ</h2>
            <span className="text-xs text-[#94A3B8]">
              {getCountryFlag(country)} {getRegionLabel(country)}
            </span>
          </div>

          {/* Avatar preview + device photo upload + quick presets + custom URL */}
          <div className="space-y-3.5 rounded-xl bg-[#0B1120] border border-[#1E293B] p-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarFileChange}
              className="hidden"
            />
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              {photoURL.trim() && isSafePhotoUrl(photoURL) && !previewAvatarFailed ? (
                <img
                  src={resolveAvatarUrl(photoURL)}
                  alt="Xem trước ảnh đại diện"
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewAvatarFailed(true)}
                  className="w-16 h-16 rounded-xl object-cover border border-white/[0.14] bg-[#0A0E16] shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-[#101827] border border-[#CBB47E]/35 flex items-center justify-center font-display text-2xl font-semibold text-[#F2F0EC] shrink-0">
                  {(displayName || username || 'C').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-[#F8FAFC]">Ảnh đại diện</p>
                  {photoURL.trim() !== (profile.photoURL ?? '').trim() && (
                    <span className="text-[11px] font-medium text-[#E4D1A1]">
                      · Chưa lưu — nhấn "Lưu thay đổi"
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#848E9E]">
                  Chọn ảnh từ máy (JPG, PNG, WebP — tự căn giữa vuông {AVATAR_OUTPUT_SIZE}×{AVATAR_OUTPUT_SIZE}), chọn mẫu cờ vua hoặc dán URL.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold bg-[#1D72F3]/20 hover:bg-[#1D72F3]/30 border border-[#4092FF]/45 text-[#CFE4FF] min-h-[38px] cursor-pointer disabled:opacity-50"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    {uploadingAvatar ? 'Đang nén ảnh...' : 'Chọn ảnh từ máy'}
                  </button>
                  {photoURL.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoURL('');
                        setAvatarUploadInfo(null);
                        setAvatarUploadError(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-[#F87171] hover:text-[#FCA5A5] min-h-[38px] px-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Gỡ ảnh
                    </button>
                  )}
                </div>
                {avatarUploadInfo && (
                  <p className="text-[11.5px] text-[#34D399]">
                    Đã tối ưu ảnh: {avatarUploadInfo}
                  </p>
                )}
                {!avatarUploadInfo && isAvatarDataUrl(photoURL) && (
                  <p className="text-[11.5px] text-[#94A3B8]">
                    Đang dùng ảnh tải từ máy (~{formatByteSizeKb(estimateDataUrlBytes(photoURL))}, đồng bộ trên tài khoản).
                  </p>
                )}
                {avatarUploadError && (
                  <p className="text-[11.5px] text-[#F87171]">{avatarUploadError}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-1">
              {AVATAR_PRESETS.map((preset) => {
                const selected = photoURL.trim() === preset.path;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setPhotoURL(preset.path);
                      setAvatarUploadInfo(null);
                      setAvatarUploadError(null);
                    }}
                    title={preset.label}
                    className={`group rounded-xl p-1.5 border transition-colors flex flex-col items-center gap-1 cursor-pointer ${
                      selected
                        ? 'border-[#4092FF] bg-[#1D72F3]/15'
                        : 'border-[#1E293B] bg-[#0A0E16] hover:border-[#334155]'
                    }`}
                  >
                    <img
                      src={resolveAvatarUrl(preset.path)}
                      alt={preset.label}
                      className="w-10 h-10 rounded-lg object-cover"
                    />
                    <span className="text-[10.5px] text-[#94A3B8] group-hover:text-[#F8FAFC] truncate w-full text-center">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-1">
              <label htmlFor="prof-avatar" className="text-xs font-semibold text-[#94A3B8]">
                Hoặc nhập URL ảnh đại diện (http/https)
              </label>
              <input
                id="prof-avatar"
                type="text"
                inputMode="url"
                value={isAvatarDataUrl(photoURL) ? '' : photoURL}
                onChange={(e) => {
                  setPhotoURL(e.target.value);
                  setAvatarUploadInfo(null);
                  setAvatarUploadError(null);
                }}
                placeholder={
                  isAvatarDataUrl(photoURL)
                    ? 'Đang dùng ảnh tải từ máy (nhập URL mới nếu muốn thay thế)'
                    : 'https://example.com/avatar.jpg'
                }
                className="w-full rounded-xl bg-[#070B14] border border-[#1E293B] focus:border-[#168BFF] focus:outline-none px-4 py-2.5 text-sm text-[#F8FAFC] min-h-[44px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prof-name" className="text-xs font-semibold text-[#94A3B8]">
                Tên hiển thị
              </label>
              <input
                id="prof-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                required
                className="w-full rounded-xl bg-[#0B1120] border border-[#1E293B] focus:border-[#168BFF] focus:outline-none px-4 py-2.5 text-sm text-[#F8FAFC] min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-country" className="text-xs font-semibold text-[#94A3B8]">
                Quốc gia / Khu vực
              </label>
              <select
                id="prof-country"
                value={country}
                onChange={(e) => setCountry(normalizeCountryCode(e.target.value))}
                className="w-full rounded-xl bg-[#0B1120] border border-[#1E293B] focus:border-[#168BFF] focus:outline-none px-3.5 py-2.5 text-sm text-[#F8FAFC] min-h-[44px] cursor-pointer"
              >
                <optgroup label="Trong nước">
                  <option value="VN">🇻🇳 Việt Nam</option>
                </optgroup>
                <optgroup label="Nước ngoài / Quốc tế">
                  {COUNTRY_OPTIONS.filter((c) => !c.isVietnam).map((c) => (
                    <option key={c.code} value={c.code}>
                      {getCountryFlag(c.code)} {c.nameVi}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-username" className="text-xs font-semibold text-[#94A3B8]">
              Tên người dùng (@username)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#64748B] select-none">@</span>
                <input
                  id="prof-username"
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24));
                    if (usernameStatus.state !== 'idle') setUsernameStatus({ state: 'idle', message: '' });
                  }}
                  maxLength={24}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  className="w-full rounded-xl bg-[#0B1120] border border-[#1E293B] focus:border-[#168BFF] focus:outline-none pl-8 pr-4 py-2.5 text-sm text-[#F8FAFC] min-h-[44px]"
                />
              </div>
              <button
                type="button"
                onClick={handleCheckUsername}
                disabled={usernameStatus.state === 'checking'}
                className="ch-btn-ghost rounded-xl px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer disabled:opacity-50"
              >
                {usernameStatus.state === 'checking' ? 'Đang kiểm...' : 'Kiểm tra'}
              </button>
            </div>
            <p
              className={`text-xs ${
                usernameStatus.state === 'available'
                  ? 'text-[#34D399]'
                  : usernameStatus.state === 'taken' || usernameStatus.state === 'invalid'
                  ? 'text-[#F87171]'
                  : 'text-[#64748B]'
              }`}
            >
              {usernameStatus.message || 'Gồm 3–24 ký tự: chữ cái không dấu, số và dấu gạch dưới (_).'}
            </p>
          </div>

          <label className="flex items-center justify-between gap-4 rounded-xl bg-[#0B1120] border border-[#1E293B] px-4 py-3 cursor-pointer">
            <span className="text-sm text-[#F8FAFC]">Hiển thị hồ sơ công khai</span>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="w-5 h-5 accent-[#0066FF]"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="ch-btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center gap-2 min-h-[44px] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </form>

        <div className="space-y-4">
          {/* Email Verification Card */}
          <div className="ch-card p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <h2 className="text-lg font-bold text-[#F8FAFC] flex items-center gap-2">
                  {isEmailVerified ? (
                    <MailCheck className="w-4 h-4 text-[#34D399] shrink-0" />
                  ) : (
                    <MailWarning className="w-4 h-4 text-[#E4D1A1] shrink-0" />
                  )}
                  Xác thực email
                </h2>
                <p className="text-xs text-[#94A3B8] break-all">
                  {firebaseUser.email ?? 'Tài khoản chưa liên kết địa chỉ email.'}
                </p>
              </div>
              <span
                className={`text-[11px] font-semibold whitespace-nowrap shrink-0 pt-1 ${
                  isEmailVerified ? 'text-[#34D399]' : 'text-[#E4D1A1]'
                }`}
              >
                {isEmailVerified ? 'Đã xác thực' : 'Chưa xác thực'}
              </span>
            </div>

            {isEmailVerified ? (
              <p className="text-xs text-[#848E9E] leading-relaxed">
                Email của bạn đã được xác nhận và đồng bộ với tài khoản ChessHard.
              </p>
            ) : firebaseUser.email ? (
              <>
                <p className="text-xs text-[#848E9E] leading-relaxed">
                  Gửi liên kết xác thực về hộp thư của bạn (kiểm tra cả mục Thư rác / Spam), mở liên kết rồi nhấn "Kiểm tra lại".
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSendVerification}
                    disabled={sendingVerify || verifyCooldown > 0}
                    className="flex-1 ch-btn-primary rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[42px] whitespace-nowrap disabled:opacity-50 cursor-pointer"
                  >
                    {sendingVerify ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <MailCheck className="w-3.5 h-3.5" />
                    )}
                    {sendingVerify
                      ? 'Đang gửi...'
                      : verifyCooldown > 0
                      ? `Gửi lại (${verifyCooldown}s)`
                      : 'Gửi email xác thực'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckVerification}
                    disabled={checkingVerify}
                    className="ch-btn-ghost rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[42px] whitespace-nowrap disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingVerify ? 'animate-spin' : ''}`} />
                    {checkingVerify ? 'Đang kiểm...' : 'Kiểm tra lại'}
                  </button>
                </div>
              </>
            ) : null}

            {verifyFeedback && (
              <p
                className={`text-xs rounded-lg px-3 py-2 border ${
                  verifyFeedback.type === 'success'
                    ? 'bg-[#34D399]/10 border-[#34D399]/30 text-[#CCF7E6]'
                    : verifyFeedback.type === 'error'
                    ? 'bg-red-500/10 border-red-500/30 text-red-300'
                    : 'bg-[#1D72F3]/10 border-[#4092FF]/30 text-[#CFE4FF]'
                }`}
              >
                {verifyFeedback.message}
              </p>
            )}
          </div>

          {/* Set / Change Password Card */}
          <form onSubmit={handlePasswordSubmit} className="ch-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[#F8FAFC] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#6BB0FF]" />
                  {hasPasswordProvider ? 'Đổi mật khẩu' : 'Cài mật khẩu'}
                </h2>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  {hasPasswordProvider
                    ? 'Nhập mật khẩu hiện tại để cập nhật mật khẩu mới cho tài khoản.'
                    : `Tài khoản Google (${firebaseUser.email ?? 'chưa có email'}) chưa có mật khẩu. Cài mật khẩu để đăng nhập thêm bằng Email.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswords((v) => !v)}
                aria-label={showPasswords ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="p-2 rounded-lg border border-[#1E293B] text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer shrink-0"
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {hasPasswordProvider && (
              <div className="space-y-1.5">
                <label htmlFor="prof-curr-pw" className="text-xs font-semibold text-[#94A3B8]">
                  Mật khẩu hiện tại
                </label>
                <input
                  id="prof-curr-pw"
                  type={showPasswords ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  className="ch-auth-input w-full rounded-xl bg-[#0B1120] border border-[#1E293B] focus:border-[#168BFF] focus:outline-none px-4 py-2.5 text-sm text-[#F8FAFC] min-h-[44px]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="prof-new-pw" className="text-xs font-semibold text-[#94A3B8]">
                Mật khẩu mới
              </label>
              <input
                id="prof-new-pw"
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={6}
                required
                placeholder="Tối thiểu 6 ký tự"
                className="ch-auth-input w-full rounded-xl bg-[#0B1120] border border-[#1E293B] focus:border-[#168BFF] focus:outline-none px-4 py-2.5 text-sm text-[#F8FAFC] min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prof-confirm-pw" className="text-xs font-semibold text-[#94A3B8]">
                Xác nhận mật khẩu mới
              </label>
              <input
                id="prof-confirm-pw"
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                minLength={6}
                required
                placeholder="Nhập lại mật khẩu mới"
                className="ch-auth-input w-full rounded-xl bg-[#0B1120] border border-[#1E293B] focus:border-[#168BFF] focus:outline-none px-4 py-2.5 text-sm text-[#F8FAFC] min-h-[44px]"
              />
            </div>

            {passwordFeedback && (
              <p
                className={`text-xs rounded-lg px-3 py-2 border ${
                  passwordFeedback.type === 'success'
                    ? 'bg-[#34D399]/10 border-[#34D399]/30 text-[#CCF7E6]'
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
                }`}
              >
                {passwordFeedback.message}
              </p>
            )}

            <button
              type="submit"
              disabled={passwordSaving}
              className="w-full ch-btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              {passwordSaving
                ? 'Đang cập nhật...'
                : hasPasswordProvider
                ? 'Đổi mật khẩu'
                : 'Cài mật khẩu'}
            </button>
          </form>

          {/* Delete Account Card */}
          <div className="ch-card p-5 space-y-4 flex flex-col justify-between border-red-500/25">
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-red-400">Xóa tài khoản</h2>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Thao tác này sẽ xóa vĩnh viễn hồ sơ, cài đặt và tài khoản ChessHard của bạn. Không thể hoàn tác.
              </p>
            </div>
            {confirmDelete ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-red-300">Bạn chắc chắn muốn xóa tài khoản?</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 rounded-xl py-2.5 text-xs font-semibold bg-[#0B1120] border border-[#1E293B] text-[#94A3B8] min-h-[44px] cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="flex-1 rounded-xl py-2.5 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white min-h-[44px] cursor-pointer"
                  >
                    {deleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full rounded-xl py-2.5 text-xs font-semibold border border-red-500/40 text-red-400 hover:bg-red-500/15 flex items-center justify-center gap-2 min-h-[44px] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Xóa tài khoản
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
