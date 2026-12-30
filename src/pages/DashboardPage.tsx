import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Crown } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { fetchLeaderboard, fetchRatingHistory } from '../services/database';
import type { LeaderboardEntry, RatingHistoryPoint } from '../types/chess';
import { formatWinRate } from '../utils/elo';
import { AI_LEVELS, TERMINATION_LABELS_VI } from '../utils/constants';
import heroArenaImg from '../assets/images/chesshard_hero_arena_1798109950376.jpg';
import chessKidsBannerImg from '../assets/images/chesskids_banner_1798644447038.jpg';
import coachAlexImg from '../assets/images/coach_alex_avatar_1798644445865.jpg';

export const DashboardPage: React.FC = () => {
  const { firebaseUser, profile, games } = useApp();
  const [topPlayers, setTopPlayers] = useState<LeaderboardEntry[]>([]);
  const [ratingHistory, setRatingHistory] = useState<RatingHistoryPoint[]>([]);

  useEffect(() => {
    fetchLeaderboard('overall').then(setTopPlayers).catch(() => setTopPlayers([]));
  }, []);

  useEffect(() => {
    if (!firebaseUser) {
      setRatingHistory([]);
      return;
    }
    fetchRatingHistory(firebaseUser.uid).then(setRatingHistory).catch(() => setRatingHistory([]));
  }, [firebaseUser]);

  const localTotal = games.length;
  const localWins = games.filter(
    (g) =>
      (g.userColor === 'w' && g.result === 'white_win') ||
      (g.userColor === 'b' && g.result === 'black_win'),
  ).length;
  const localDraws = games.filter((g) => g.result === 'draw').length;

  const totalGames = profile ? Math.max(profile.totalGames, localTotal) : localTotal;
  const wins = profile ? Math.max(profile.wins, localWins) : localWins;
  const currentElo = profile?.rating ?? 1200;
  const rankIdx = firebaseUser ? topPlayers.findIndex((p) => p.uid === firebaseUser.uid) : -1;
  const rankLabel = rankIdx >= 0 ? `#${rankIdx + 1}` : 'Chưa xếp hạng';

  const chartData =
    ratingHistory.length > 0
      ? ratingHistory.map((pt, idx) => ({ label: `#${idx + 1}`, rating: pt.rating }))
      : [{ label: 'Khởi đầu', rating: currentElo }];

  return (
    <div className="space-y-10 lg:space-y-8">
      {/* Open Architectural Hero */}
      <section className="relative overflow-hidden border-b border-white/[0.08] -mx-4 sm:-mx-6 lg:-mx-10 -mt-6 sm:-mt-7 lg:-mt-5 px-4 sm:px-6 lg:px-10 pt-10 pb-10 sm:pt-12 sm:pb-12 lg:pt-10 lg:pb-11">
        <img
          src={heroArenaImg}
          alt="Bàn cờ ChessHard"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-[72%_42%] opacity-48"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(96deg, #06080D 0%, rgba(6,8,13,0.94) 36%, rgba(6,8,13,0.68) 68%, rgba(6,8,13,0.34) 100%)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-24"
          style={{
            background: 'linear-gradient(180deg, rgba(6,8,13,0) 0%, #06080D 100%)',
          }}
        />

        <div className="relative z-10 max-w-2xl space-y-4 lg:space-y-3.5">
          <div className="flex items-center gap-3">
            <span className="w-8 h-px bg-[#4092FF]/80" />
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-[#9EBCE8]">
              Think Deeper · Play Harder
            </p>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[46px] xl:text-[52px] font-semibold tracking-[-0.01em] leading-[1.06] text-[#F2F0EC] text-balance">
            {firebaseUser ? (
              <>
                Chào mừng trở lại,{' '}
                <span className="text-[#DDE9FA]">
                  {profile?.displayName ?? 'Kỳ thủ'}
                </span>
              </>
            ) : (
              <>
                Nghệ thuật cờ vua
                <br />
                ở <span className="text-[#DDE9FA]">đẳng cấp tuyệt đối</span>
              </>
            )}
          </h1>

          <p className="text-[14px] text-[#A4ACB9] leading-[1.6] max-w-xl font-normal">
            Thi đấu trực tuyến tốc độ cao, thách thức Stockfish 19 từ cấp độ cơ bản đến 4000+, lưu trữ lịch sử tự động và phân tích nước đi chuyên sâu bằng tiếng Việt.
          </p>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <Link
              to="/play/online"
              className="ch-btn-primary rounded-[6px] px-7 py-3.5 text-[13px] font-semibold tracking-[0.02em] inline-flex items-center gap-2.5 whitespace-nowrap min-h-[46px]"
            >
              Chơi ngay
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/play/ai"
              className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-[#E5E3DE] hover:text-[#4092FF] pb-1 border-b border-white/25 hover:border-[#4092FF] transition-colors whitespace-nowrap"
            >
              Đấu với Stockfish 19
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
            <Link
              to="/coach-trung"
              className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-[#9EBCE8] hover:text-[#F2F0EC] pb-1 border-b border-[#4092FF]/35 hover:border-[#F2F0EC]/60 transition-colors whitespace-nowrap"
            >
              Học cùng HLV Trung
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Open Hairline Metric Ledger */}
      <section aria-label="Chỉ số cá nhân" className="border-b border-white/[0.08] pb-7 lg:pb-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-6">
          <div className="pr-5 lg:pr-8 border-r border-white/[0.08]">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6E7786]">ELO hiện tại</p>
            <p className="font-display text-3xl sm:text-[38px] font-semibold leading-none text-[#F2F0EC] mt-2 tabular-nums">
              {firebaseUser ? currentElo : 'Khách'}
            </p>
            <p className="text-[12px] text-[#7D8696] mt-2.5">
              {firebaseUser
                ? `Cao nhất ${profile?.highestRating ?? 1200}`
                : 'Đăng nhập để ghi nhận hạng'}
            </p>
          </div>

          <div className="pl-5 lg:px-8 lg:border-r border-white/[0.08]">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6E7786]">Tổng số ván</p>
            <p className="font-display text-3xl sm:text-[38px] font-semibold leading-none text-[#F2F0EC] mt-2 tabular-nums">
              {totalGames}
            </p>
            <p className="text-[12px] text-[#7D8696] mt-2">
              {wins} thắng · {localDraws} hòa
            </p>
          </div>

          <div className="pr-5 lg:px-8 border-r border-white/[0.08]">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6E7786]">Tỷ lệ thắng</p>
            <p className="font-display text-3xl sm:text-[38px] font-semibold leading-none text-[#78C299] mt-2 tabular-nums">
              {formatWinRate(wins, totalGames)}
            </p>
            <p className="text-[12px] text-[#7D8696] mt-2.5">Từ lịch sử thực tế</p>
          </div>

          <div className="pl-5 lg:pl-8">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6E7786]">
              Thứ hạng toàn cầu
            </p>
            <p
              className={`font-display font-semibold leading-tight text-[#6BB0FF] mt-3 ${
                rankIdx >= 0
                  ? 'text-4xl sm:text-[42px] tabular-nums whitespace-nowrap leading-none'
                  : 'text-[20px] sm:text-[28px] xl:text-[32px] pt-1'
              }`}
            >
              {rankLabel}
            </p>
            <p className="text-[12px] text-[#7D8696] mt-2.5">Tối thiểu 5 trận xếp hạng</p>
          </div>
        </div>
      </section>

      {/* ChessKids White & Blue Section */}
      <section
        aria-label="ChessKids cho trẻ em"
        className="rounded-2xl overflow-hidden bg-gradient-to-br from-[#FFFFFF] via-[#F4F9FF] to-[#E0F2FE] border border-[#BFDBFE] text-[#0F172A] grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-sm"
      >
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-[12px] font-semibold tracking-[0.12em] uppercase text-[#0284C7]">
              ChessKids · Góc học cờ thiếu nhi
            </p>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold leading-[1.12] text-[#0F172A] text-balance">
              Học giải cờ vua vui cùng HLV Alex
            </h2>
            <p className="text-[14.5px] leading-[1.65] text-[#334155] max-w-xl">
              Không gian riêng tông trắng xanh dịu mắt dành cho các bé mới bắt đầu. HLV Alex hướng dẫn từng nước đi qua mũi tên trực quan, gợi ý nhẹ nhàng và 12 bài tập từ làm quen quân cờ đến chiếu hết.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#DBEAFE]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#EFF6FF] border border-[#BFDBFE] shrink-0">
                <img
                  src={coachAlexImg}
                  alt="HLV Alex"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-[#0F172A] truncate">HLV Alex</p>
                <p className="text-[12.5px] text-[#475569] truncate">
                  12 bài tập · 3 cấp độ · Lưu sao tự động
                </p>
              </div>
            </div>

            <Link
              to="/kids"
              className="inline-flex items-center gap-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-[13.5px] px-6 py-3 transition-colors whitespace-nowrap min-h-[46px]"
            >
              Vào ChessKids
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[210px] lg:min-h-full bg-[#E0F2FE]">
          <img
            src={chessKidsBannerImg}
            alt="Bàn cờ trắng xanh ChessKids dành cho trẻ em"
            referrerPolicy="no-referrer"
            className="w-full h-full lg:absolute lg:inset-0 object-cover object-center"
          />
        </div>
      </section>

      {/* Main Split: Rating Curve & Honor Roll */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
        <div className="lg:col-span-7 flex flex-col">
          <div className="flex items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
            <div>
              <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#F2F0EC] leading-tight">
                Biểu đồ phát triển ELO
              </h2>
              <p className="text-[13px] text-[#848E9E] mt-1">
                {ratingHistory.length > 0
                  ? 'Tiến trình xếp hạng cạnh tranh theo từng ván'
                  : 'Hoàn thành các trận trực tuyến xếp hạng để ghi nhận đường cong ELO.'}
              </p>
            </div>
            <Link
              to="/profile"
              className="text-[12px] text-[#6BB0FF] hover:text-[#98C8FF] inline-flex items-center gap-1 whitespace-nowrap shrink-0 pb-0.5"
            >
              Hồ sơ <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="h-64 w-full pt-6">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="eloFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1D72F3" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#1D72F3" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(242,240,236,0.05)" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="rgba(242,240,236,0.12)"
                  tick={{ fill: '#6E7786', fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  stroke="rgba(242,240,236,0.0)"
                  tick={{ fill: '#6E7786', fontSize: 11 }}
                  tickLine={false}
                  domain={['dataMin - 40', 'dataMax + 40']}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A0E16',
                    borderColor: 'rgba(242,240,236,0.14)',
                    borderRadius: 6,
                    color: '#F2F0EC',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="rating"
                  stroke="#4092FF"
                  strokeWidth={1.8}
                  fill="url(#eloFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top 10 Honor Roll Preview */}
        <div className="lg:col-span-5 flex flex-col">
          <div className="flex items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
            <div>
              <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#F2F0EC] leading-tight">
                Bảng danh vọng Top 10
              </h2>
              <p className="text-[13px] text-[#848E9E] mt-1">
                Cập nhật theo thời gian thực
              </p>
            </div>
            <Link
              to="/leaderboard"
              className="text-[12px] text-[#6BB0FF] hover:text-[#98C8FF] inline-flex items-center gap-1 whitespace-nowrap shrink-0 pb-0.5"
            >
              Xem tất cả <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {topPlayers.length === 0 ? (
            <div className="flex-1 flex flex-col items-start justify-center py-10 space-y-3 border-b border-white/[0.06]">
              <Crown className="w-5 h-5 text-[#CBB47E]/80" strokeWidth={1.5} />
              <p className="font-display text-xl text-[#F2F0EC]">Ngôi vị đang chờ kỳ thủ đầu tiên</p>
              <p className="text-[13px] text-[#848E9E] leading-relaxed max-w-sm">
                Cần tối thiểu 5 ván trực tuyến xếp hạng hợp lệ để xuất hiện trên bảng xếp hạng. ChessHard tuyệt đối không hiển thị dữ liệu giả lập.
              </p>
              <Link
                to="/play/online"
                className="pt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6BB0FF] hover:text-[#98C8FF] border-b border-[#4092FF]/40 pb-0.5 transition-colors"
              >
                Bắt đầu thi đấu trực tuyến
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.07]">
              {topPlayers.slice(0, 6).map((p, idx) => (
                <div key={p.uid} className="flex items-center justify-between py-3.5 gap-3">
                  <div className="flex items-center gap-4 min-w-0">
                    <span
                      className={`w-5 font-display text-lg font-semibold tabular-nums ${
                        idx === 0 ? 'text-[#CBB47E]' : 'text-[#6E7786]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="text-[14px] font-medium text-[#F2F0EC] truncate">
                      {p.displayName}
                    </span>
                  </div>
                  <span className="text-[13px] font-mono-num font-medium text-[#6BB0FF]">
                    {p.rating}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recent Games Ledger + Extreme 4000+ Feature */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 pt-2">
        <div className="lg:col-span-8">
          <div className="flex items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
            <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#F2F0EC] leading-tight">
              Biên bản gần đây
            </h2>
            <Link
              to="/history"
              className="text-[12px] text-[#6BB0FF] hover:text-[#98C8FF] inline-flex items-center gap-1 whitespace-nowrap shrink-0 pb-0.5"
            >
              Toàn bộ lịch sử <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {games.length === 0 ? (
            <div className="py-12 border-b border-white/[0.06] space-y-1.5">
              <p className="font-display text-xl text-[#D8DCE3]">Chưa có biên bản thi đấu</p>
              <p className="text-[13px] text-[#7D8696]">
                Hoàn thành một ván cờ để hệ thống tự động lưu lịch sử và mở phân tích chuyên sâu với Stockfish.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.07]">
              {games.slice(0, 5).map((g) => {
                const isDraw = g.result === 'draw';
                const won =
                  (g.userColor === 'w' && g.result === 'white_win') ||
                  (g.userColor === 'b' && g.result === 'black_win');
                const opp = g.userColor === 'w' ? g.blackName : g.whiteName;
                return (
                  <div key={g.id} className="py-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[#F2F0EC] truncate">
                        Đối đầu {opp}
                      </p>
                      <p className="text-[12px] text-[#7D8696] mt-0.5">
                        {g.timeControlLabel} · {g.moveCount} nước ·{' '}
                        {TERMINATION_LABELS_VI[g.terminationReason] ?? g.terminationReason}
                      </p>
                    </div>
                    <div className="flex items-center gap-5 shrink-0">
                      <span
                        className={`text-[12px] font-medium ${
                          isDraw
                            ? 'text-[#CBB47E]'
                            : won
                            ? 'text-[#78C299]'
                            : 'text-[#D67878]'
                        }`}
                      >
                        {isDraw ? 'Hòa' : won ? 'Thắng' : 'Thua'}
                      </span>
                      <Link
                        to={`/analysis?gameId=${encodeURIComponent(g.id)}`}
                        className="text-[12px] text-[#6BB0FF] hover:text-[#98C8FF] inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        Phân tích <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Extreme 4000+ Editorial Feature */}
        <aside className="lg:col-span-4 relative border border-white/[0.09] bg-[#0A0E16] rounded-[8px] p-7 flex flex-col justify-between gap-8 overflow-hidden">
          <div
            className="absolute top-0 inset-x-0 h-px"
            style={{
              background:
                'linear-gradient(90deg, rgba(203,180,126,0) 0%, rgba(203,180,126,0.55) 50%, rgba(64,146,255,0) 100%)',
            }}
          />
          <div className="space-y-3">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#CBB47E]">
              Phòng thử thách tối thượng
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#F2F0EC] tracking-wide">
              ChessHard Extreme
            </h2>
            <p className="font-display text-[56px] font-semibold leading-none text-[#F2F0EC] tabular-nums pt-1">
              4000<span className="text-[#4092FF]">+</span>
            </p>
            <p className="text-[13px] text-[#8E97A6] leading-[1.68] pt-1">
              Stockfish 19 mở khóa toàn bộ sức mạnh, không giới hạn Skill Level hay UCI_Elo. Sức mạnh thực tế phụ thuộc vào phần cứng và thời gian suy nghĩ.
            </p>
          </div>
          <Link
            to="/play/ai?level=16"
            className="ch-btn-ghost rounded-[6px] py-3.5 px-5 text-[13px] font-medium inline-flex items-center justify-between gap-2 min-h-[46px] hover:border-[#CBB47E]/60"
          >
            <span>Thách thức Cấp {AI_LEVELS[15].level}</span>
            <ArrowRight className="w-4 h-4 text-[#CBB47E]" />
          </Link>
        </aside>
      </section>
    </div>
  );
};
