import React, { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fetchLeaderboard } from '../services/database';
import type { LeaderboardEntry } from '../types/chess';
import { formatWinRate } from '../utils/elo';
import { LEADERBOARD_MIN_RANKED_GAMES } from '../utils/constants';
import { getCountryFlag, getCountryLabel, getRegionLabel } from '../utils/country';

type Category = 'overall' | 'bullet' | 'blitz' | 'rapid';

const TABS: Array<{ id: Category; label: string }> = [
  { id: 'overall', label: 'Tổng thể' },
  { id: 'bullet', label: 'Bullet' },
  { id: 'blitz', label: 'Blitz' },
  { id: 'rapid', label: 'Rapid' },
];

export const LeaderboardPage: React.FC = () => {
  const { firebaseUser, profile } = useApp();
  const [category, setCategory] = useState<Category>('overall');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchLeaderboard(category)
      .then((res) => setEntries(res))
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [category]);

  const userRankIdx = firebaseUser ? entries.findIndex((e) => e.uid === firebaseUser.uid) : -1;
  const podium = [entries[1], entries[0], entries[2]];
  const restSlots = Array.from({ length: 7 }).map((_, i) => ({
    rank: i + 4,
    entry: entries[i + 3] ?? null,
  }));

  return (
    <div className="max-w-5xl space-y-10">
      <header className="space-y-6 border-b border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#CBB47E]">
              Bảng danh vọng
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F2F0EC] leading-[1.08]">
              Top 10 Kỳ thủ <span className="text-[#DDE9FA]">ChessHard</span>
            </h1>
            <p className="text-[13.5px] text-[#848E9E]">
              Xếp hạng thực từ Firestore · Tối thiểu {LEADERBOARD_MIN_RANKED_GAMES} ván xếp hạng hợp lệ · Không dùng dữ liệu giả lập.
            </p>
          </div>
        </div>

        {/* Underline Category Tabs */}
        <div className="flex items-center gap-7 overflow-x-auto -mb-px">
          {TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`pb-3.5 text-[13px] font-medium border-b-2 transition-colors whitespace-nowrap min-h-[42px] ${
                  active
                    ? 'border-[#4092FF] text-[#F2F0EC]'
                    : 'border-transparent text-[#7D8696] hover:text-[#D8DCE3]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Personal Standing Strip */}
      {firebaseUser && (
        <div className="flex items-center justify-between gap-4 py-4 px-5 bg-[#0A0E16] border border-white/[0.08] rounded-[6px]">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E7786]">
              Vị thế của bạn ({TABS.find((t) => t.id === category)?.label})
            </p>
            <p className="text-[15px] font-medium text-[#F2F0EC] truncate mt-0.5">
              <span title={`${getCountryLabel(profile?.country)} (${getRegionLabel(profile?.country)})`}>
                {getCountryFlag(profile?.country)}
              </span>{' '}
              {profile?.displayName ?? 'Kỳ thủ'} ·{' '}
              <span className="text-[#8E97A6] font-normal">
                {userRankIdx >= 0 ? `Hạng #${userRankIdx + 1}` : 'Chưa vào Top 10'}
              </span>
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-display text-3xl font-semibold text-[#6BB0FF] leading-none tabular-nums">
              {category === 'overall'
                ? profile?.rating ?? 1200
                : profile?.[category]?.rating ?? 1200}
            </p>
            <p className="text-[11px] text-[#7D8696] mt-1">
              {profile?.rankedGames ?? 0}/{LEADERBOARD_MIN_RANKED_GAMES} trận xếp hạng
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-[6px] bg-[#0A0E16] border border-white/[0.06] animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Dignified Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-end">
            {podium.map((entry, idx) => {
              const rank = idx === 0 ? 2 : idx === 1 ? 1 : 3;
              const roman = rank === 1 ? 'I' : rank === 2 ? 'II' : 'III';
              const topRule =
                rank === 1
                  ? 'border-t-[#CBB47E]'
                  : rank === 2
                  ? 'border-t-[#AEB6C2]/70'
                  : 'border-t-[#8A6E4B]/70';
              const accentColor =
                rank === 1 ? 'text-[#CBB47E]' : rank === 2 ? 'text-[#C2C9D3]' : 'text-[#A0825B]';

              return (
                <div
                  key={rank}
                  className={`bg-[#0A0E16] border border-white/[0.08] border-t-2 ${topRule} rounded-[6px] px-6 ${
                    rank === 1 ? 'py-10 md:py-12' : 'py-8'
                  } text-center flex flex-col items-center gap-2.5`}
                >
                  <div className="flex items-center gap-2">
                    {rank === 1 && <Crown className="w-4 h-4 text-[#CBB47E]" strokeWidth={1.6} />}
                    <span className={`font-display text-xl font-semibold tracking-[0.14em] ${accentColor}`}>
                      {roman}
                    </span>
                  </div>

                  {entry ? (
                    <>
                      <p className="font-display text-2xl font-semibold text-[#F2F0EC] truncate max-w-full mt-1">
                        <span
                          className="mr-1.5"
                          title={`${getCountryLabel(entry.country)} (${getRegionLabel(entry.country)})`}
                        >
                          {getCountryFlag(entry.country)}
                        </span>
                        {entry.displayName}
                      </p>
                      <p className="text-xl font-mono-num font-medium text-[#6BB0FF]">
                        {entry.rating}
                      </p>
                      <p className="text-[12px] text-[#7D8696] mt-0.5">
                        {entry.rankedGames} trận · {entry.wins}T/{entry.draws}H/{entry.losses}B ·{' '}
                        {formatWinRate(entry.wins, entry.rankedGames)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-display text-xl text-[#7D8696] mt-1">Vị trí đang mở</p>
                      <p className="text-[12px] text-[#5C6574]">Đang chờ kỳ thủ đủ điều kiện</p>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Ranks 4–10 Ledger Table */}
          <div className="overflow-x-auto border-t border-white/[0.08]">
            <table className="w-full text-[13.5px] text-left min-w-[600px]">
              <thead className="border-b border-white/[0.08] text-[11px] uppercase tracking-[0.16em] text-[#6E7786]">
                <tr>
                  <th className="py-4 pr-4 font-medium">Hạng</th>
                  <th className="py-4 px-4 font-medium">Kỳ thủ</th>
                  <th className="py-4 px-4 text-right font-medium">ELO</th>
                  <th className="py-4 px-4 text-right font-medium">Số trận</th>
                  <th className="py-4 px-4 text-right font-medium">T / H / B</th>
                  <th className="py-4 pl-4 text-right font-medium">Tỷ lệ thắng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {restSlots.map(({ rank, entry }) => (
                  <tr key={rank} className="hover:bg-white/[0.018] transition-colors">
                    <td className="py-4 pr-4 font-display text-lg font-medium text-[#6E7786] tabular-nums">
                      {rank}
                    </td>
                    <td className="py-4 px-4">
                      {entry ? (
                        <span className="font-medium text-[#F2F0EC]">
                          <span
                            className="mr-1.5"
                            title={`${getCountryLabel(entry.country)} (${getRegionLabel(entry.country)})`}
                          >
                            {getCountryFlag(entry.country)}
                          </span>
                          {entry.displayName}
                        </span>
                      ) : (
                        <span className="text-[#5C6574]">Vị trí đang trống</span>
                      )}
                    </td>
                    <td className="py-4 px-4 text-right font-mono-num text-[#6BB0FF]">
                      {entry ? entry.rating : '—'}
                    </td>
                    <td className="py-4 px-4 text-right font-mono-num text-[#A4ACB9]">
                      {entry ? entry.rankedGames : '—'}
                    </td>
                    <td className="py-4 px-4 text-right font-mono-num text-[#7D8696]">
                      {entry ? `${entry.wins}/${entry.draws}/${entry.losses}` : '—'}
                    </td>
                    <td className="py-4 pl-4 text-right font-mono-num text-[#78C299]">
                      {entry ? formatWinRate(entry.wins, entry.rankedGames) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
