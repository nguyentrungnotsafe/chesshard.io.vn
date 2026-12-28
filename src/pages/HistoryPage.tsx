import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Copy, Download, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TERMINATION_LABELS_VI } from '../utils/constants';

type FilterKey = 'all' | 'win' | 'draw' | 'loss' | 'ai' | 'online' | 'ranked';

const FILTERS: Array<{ id: FilterKey; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'win', label: 'Chiến thắng' },
  { id: 'draw', label: 'Hòa' },
  { id: 'loss', label: 'Thất bại' },
  { id: 'ai', label: 'Đấu với máy' },
  { id: 'online', label: 'Trực tuyến' },
  { id: 'ranked', label: 'Xếp hạng' },
];

const PAGE_SIZE = 10;

export const HistoryPage: React.FC = () => {
  const { games, showToast } = useApp();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return games.filter((g) => {
      const won =
        (g.userColor === 'w' && g.result === 'white_win') ||
        (g.userColor === 'b' && g.result === 'black_win');
      const isDraw = g.result === 'draw';
      if (filter === 'win' && !won) return false;
      if (filter === 'draw' && !isDraw) return false;
      if (filter === 'loss' && (won || isDraw)) return false;
      if (filter === 'ai' && g.mode !== 'ai') return false;
      if (filter === 'online' && g.mode !== 'online_casual' && g.mode !== 'online_ranked') return false;
      if (filter === 'ranked' && !g.ranked) return false;
      if (q) {
        const opp = (g.userColor === 'w' ? g.blackName : g.whiteName).toLowerCase();
        if (!opp.includes(q) && !g.timeControlLabel.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [games, filter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const downloadPgn = (id: string, pgn: string) => {
    const blob = new Blob([pgn], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chesshard-${id}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-5xl space-y-9">
      <header className="space-y-6 border-b border-white/[0.08]">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#6E7786]">
              Kho lưu trữ biên bản
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F2F0EC] leading-[1.08]">
              Lịch sử ván đấu
            </h1>
            <p className="text-[13.5px] text-[#848E9E]">
              Tự động lưu trên thiết bị và đồng bộ an toàn theo tài khoản khi bạn đăng nhập.
            </p>
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-[#6E7786] absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm đối thủ, thời gian..."
              className="ch-input-minimal w-full pl-7 pr-2 py-2.5 text-[13.5px]"
            />
          </div>
        </div>

        {/* Underline Filter Tabs */}
        <div className="flex items-center gap-6 overflow-x-auto -mb-px">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFilter(f.id);
                  setPage(1);
                }}
                className={`pb-3.5 text-[13px] font-medium border-b-2 transition-colors whitespace-nowrap min-h-[42px] ${
                  active
                    ? 'border-[#4092FF] text-[#F2F0EC]'
                    : 'border-transparent text-[#7D8696] hover:text-[#D8DCE3]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Match Archive Ledger */}
      <div className="divide-y divide-white/[0.07] border-b border-white/[0.08]">
        {paged.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <p className="font-display text-2xl text-[#D8DCE3]">Chưa có biên bản nào</p>
            <p className="text-[13.5px] text-[#7D8696]">
              Bắt đầu một ván đấu với máy hoặc trực tuyến để hệ thống tự động lưu giữ biên bản.
            </p>
          </div>
        ) : (
          paged.map((g) => {
            const won =
              (g.userColor === 'w' && g.result === 'white_win') ||
              (g.userColor === 'b' && g.result === 'black_win');
            const isDraw = g.result === 'draw';
            const opp = g.userColor === 'w' ? g.blackName : g.whiteName;
            const dateStr = new Date(g.createdAt).toLocaleDateString('vi-VN');

            return (
              <div
                key={g.id}
                className="py-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.014] -mx-2 px-2 rounded-[6px] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-[12px] font-medium w-12 shrink-0 ${
                        isDraw ? 'text-[#CBB47E]' : won ? 'text-[#78C299]' : 'text-[#D67878]'
                      }`}
                    >
                      {isDraw ? 'Hòa' : won ? 'Thắng' : 'Thua'}
                    </span>
                    <span className="text-[15px] font-medium text-[#F2F0EC] truncate">
                      Đối đầu {opp}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#7D8696] pl-15">
                    {dateStr} · {g.timeControlLabel} · {g.moveCount} nước ·{' '}
                    {TERMINATION_LABELS_VI[g.terminationReason] ?? g.terminationReason}
                    {g.hasAnalysis && g.whiteAccuracy !== undefined
                      ? ` · Chính xác ${g.userColor === 'w' ? g.whiteAccuracy : g.blackAccuracy}%`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0 pl-15 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(g.finalFen);
                      showToast('Đã sao chép FEN.', 'success');
                    }}
                    title="Sao chép FEN"
                    aria-label="Sao chép FEN"
                    className="p-2 text-[#7D8696] hover:text-[#F2F0EC] transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
                  >
                    <Copy className="w-4 h-4" strokeWidth={1.6} />
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadPgn(g.id, g.pgn)}
                    title="Tải PGN"
                    aria-label="Tải PGN"
                    className="p-2 text-[#7D8696] hover:text-[#F2F0EC] transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
                  >
                    <Download className="w-4 h-4" strokeWidth={1.6} />
                  </button>
                  <Link
                    to={`/analysis?gameId=${encodeURIComponent(g.id)}`}
                    className="inline-flex items-center gap-1 text-[13px] font-medium text-[#6BB0FF] hover:text-[#98C8FF] pl-2 whitespace-nowrap min-h-[38px]"
                  >
                    Phân tích
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-6 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="text-[13px] text-[#A4ACB9] hover:text-[#F2F0EC] disabled:opacity-35 transition-colors"
          >
            ← Trang trước
          </button>
          <span className="text-[12px] text-[#6E7786] font-mono-num">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="text-[13px] text-[#A4ACB9] hover:text-[#F2F0EC] disabled:opacity-35 transition-colors"
          >
            Trang sau →
          </button>
        </div>
      )}
    </div>
  );
};
