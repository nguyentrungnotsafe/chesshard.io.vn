import React from 'react';
import { Link } from 'react-router-dom';
import { LogOut, Volume2, VolumeX } from 'lucide-react';
import { Chessboard } from '../components/Chessboard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useApp } from '../context/AppContext';
import type { AnimationSpeed, BoardThemeId, PieceStyleId } from '../types/chess';
import { BOARD_THEMES } from '../utils/constants';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, firebaseUser, profile, logout } = useApp();

  return (
    <div className="max-w-5xl space-y-10">
      <header className="space-y-2 pb-7 border-b border-white/[0.08]">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[#6E7786]">Tùy biến cá nhân</p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F2F0EC] leading-[1.08]">
          Cài đặt
        </h1>
        <p className="text-[13.5px] text-[#848E9E]">
          Điều chỉnh bàn cờ, âm thanh, quy tắc hỗ trợ và ngôn ngữ hiển thị theo phong cách riêng của bạn.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-10 lg:gap-12 items-start">
        <div className="space-y-10">
          {/* Appearance */}
          <section className="space-y-6 pb-8 border-b border-white/[0.08]">
            <h2 className="font-display text-2xl font-semibold text-[#F2F0EC]">
              Giao diện &amp; Bàn cờ
            </h2>

            <div className="space-y-2.5">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E7786]">Nền ứng dụng</p>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['dark', 'Obsidian Đêm (Mặc định)'],
                    ['amoled', 'AMOLED Đen tuyền'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => updateSettings({ theme: val })}
                    className={`rounded-[6px] px-4 py-3 text-[13px] font-medium border min-h-[44px] transition-colors ${
                      settings.theme === val
                        ? 'bg-[#101A2C] border-[#4092FF] text-[#F2F0EC]'
                        : 'bg-transparent border-white/[0.09] text-[#848E9E] hover:text-[#F2F0EC]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E7786]">Chủ đề bàn cờ</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                  const t = BOARD_THEMES[id];
                  const active = settings.boardTheme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateSettings({ boardTheme: id })}
                      className={`rounded-[6px] p-2.5 border text-left transition-colors min-h-[46px] flex items-center gap-3 ${
                        active
                          ? 'bg-[#101A2C] border-[#4092FF] text-[#F2F0EC]'
                          : 'bg-transparent border-white/[0.08] text-[#848E9E] hover:text-[#F2F0EC]'
                      }`}
                    >
                      <div className="w-7 h-7 rounded-[3px] overflow-hidden grid grid-cols-2 grid-rows-2 shrink-0 border border-white/[0.1]">
                        <span style={{ backgroundColor: t.light }} />
                        <span style={{ backgroundColor: t.dark }} />
                        <span style={{ backgroundColor: t.dark }} />
                        <span style={{ backgroundColor: t.light }} />
                      </div>
                      <span className="text-[12.5px] font-medium truncate">{t.nameVi}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E7786]">Kiểu quân cờ</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['neo', 'Neo Hiện đại'],
                      ['classic', 'Cổ điển'],
                    ] as [PieceStyleId, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateSettings({ pieceStyle: id })}
                      className={`rounded-[6px] py-2.5 px-3 text-[12.5px] font-medium border min-h-[42px] transition-colors ${
                        settings.pieceStyle === id
                          ? 'bg-[#101A2C] border-[#4092FF] text-[#F2F0EC]'
                          : 'bg-transparent border-white/[0.08] text-[#848E9E] hover:text-[#F2F0EC]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E7786]">
                  Tốc độ hoạt ảnh
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['fast', 'Nhanh'],
                      ['normal', 'Vừa'],
                      ['none', 'Tắt'],
                    ] as [AnimationSpeed, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateSettings({ animationSpeed: id })}
                      className={`rounded-[6px] py-2.5 px-2 text-[12.5px] font-medium border min-h-[42px] transition-colors ${
                        settings.animationSpeed === id
                          ? 'bg-[#101A2C] border-[#4092FF] text-[#F2F0EC]'
                          : 'bg-transparent border-white/[0.08] text-[#848E9E] hover:text-[#F2F0EC]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {(
                [
                  ['showCoordinates', 'Hiển thị tọa độ bàn cờ (a–h, 1–8)'],
                  ['showLegalMoves', 'Gợi ý ô nước đi hợp lệ'],
                  ['highlightLastMove', 'Đánh dấu nước đi vừa thực hiện'],
                  ['soundEnabled', 'Âm thanh nước đi và đồng hồ'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-4 py-3.5 cursor-pointer"
                >
                  <span className="text-[14px] text-[#D8DCE3] flex items-center gap-2.5">
                    {key === 'soundEnabled' &&
                      (settings.soundEnabled ? (
                        <Volume2 className="w-4 h-4 text-[#6BB0FF]" strokeWidth={1.6} />
                      ) : (
                        <VolumeX className="w-4 h-4 text-[#6E7786]" strokeWidth={1.6} />
                      ))}
                    {label}
                  </span>
                  <input
                    type="checkbox"
                    checked={settings[key]}
                    onChange={(e) => updateSettings({ [key]: e.target.checked })}
                    className="w-4 h-4 accent-[#1D72F3]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Gameplay */}
          <section className="space-y-4 pb-8 border-b border-white/[0.08]">
            <h2 className="font-display text-2xl font-semibold text-[#F2F0EC]">Tùy chọn lối chơi</h2>
            <div className="divide-y divide-white/[0.06]">
              {(
                [
                  ['autoQueen', 'Tự động phong Hậu khi tốt đến hàng cuối'],
                  ['confirmResign', 'Hỏi xác nhận trước khi đầu hàng'],
                  ['confirmDraw', 'Hỏi xác nhận trước khi cầu hòa'],
                  ['premoveEnabled', 'Cho phép chuẩn bị trước nước đi (Premove)'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-4 py-3.5 cursor-pointer"
                >
                  <span className="text-[14px] text-[#D8DCE3]">{label}</span>
                  <input
                    type="checkbox"
                    checked={settings[key]}
                    onChange={(e) => updateSettings({ [key]: e.target.checked })}
                    className="w-4 h-4 accent-[#1D72F3]"
                  />
                </label>
              ))}

              <div className="flex items-center justify-between gap-4 py-3.5">
                <span className="text-[14px] text-[#D8DCE3]">Góc nhìn bàn cờ mặc định</span>
                <div className="flex gap-2">
                  {(['w', 'b'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateSettings({ defaultOrientation: c })}
                      className={`rounded-[6px] px-3.5 py-1.5 text-[12.5px] font-medium border min-h-[36px] transition-colors ${
                        settings.defaultOrientation === c
                          ? 'bg-[#101A2C] border-[#4092FF] text-[#F2F0EC]'
                          : 'bg-transparent border-white/[0.08] text-[#848E9E] hover:text-[#F2F0EC]'
                      }`}
                    >
                      {c === 'w' ? 'Trắng' : 'Đen'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Language & PWA */}
          <section className="space-y-5">
            <h2 className="font-display text-2xl font-semibold text-[#F2F0EC]">
              Ngôn ngữ &amp; Ứng dụng
            </h2>
            <div className="flex items-center justify-between gap-4 py-3 border-b border-white/[0.06]">
              <span className="text-[14px] text-[#D8DCE3]">Ngôn ngữ hiển thị</span>
              <div className="flex gap-2">
                {(
                  [
                    ['vi', 'Tiếng Việt'],
                    ['en', 'English'],
                  ] as const
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => updateSettings({ language: code })}
                    className={`rounded-[6px] px-3.5 py-1.5 text-[12.5px] font-medium border min-h-[36px] transition-colors ${
                      settings.language === code
                        ? 'bg-[#101A2C] border-[#4092FF] text-[#F2F0EC]'
                        : 'bg-transparent border-white/[0.08] text-[#848E9E] hover:text-[#F2F0EC]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-w-xs pt-1">
              <PWAInstallButton fullWidth />
            </div>
          </section>
        </div>

        {/* Sticky Live Preview & Account */}
        <aside className="space-y-6 lg:sticky lg:top-8">
          <div className="space-y-3">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6E7786]">
              Xem trước bàn cờ
            </p>
            <Chessboard
              fen="r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"
              orientation={settings.defaultOrientation}
              interactive={false}
              boardTheme={settings.boardTheme}
              pieceStyle={settings.pieceStyle}
              showCoordinates={settings.showCoordinates}
              highlightLastMove={settings.highlightLastMove}
              lastMove={{ from: 'g1', to: 'f3' }}
              sizeClassName="w-full"
            />
          </div>

          <div className="border-t border-white/[0.08] pt-5 space-y-4">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#6E7786]">Tài khoản</p>
            {firebaseUser ? (
              <>
                <div>
                  <p className="text-[15px] font-medium text-[#F2F0EC] truncate">
                    {profile?.displayName ?? firebaseUser.displayName ?? firebaseUser.email}
                  </p>
                  <p className="text-[12.5px] text-[#7D8696] truncate">{firebaseUser.email}</p>
                </div>
                <div className="flex flex-col gap-2">
                  <Link
                    to="/profile"
                    className="ch-btn-ghost rounded-[6px] py-2.5 text-center text-[13px] font-medium min-h-[42px] flex items-center justify-center"
                  >
                    Quản lý hồ sơ
                  </Link>
                  <button
                    type="button"
                    onClick={logout}
                    className="rounded-[6px] py-2.5 text-[13px] font-medium border border-[#D67878]/35 text-[#EBA3A3] hover:bg-[#211013] flex items-center justify-center gap-2 min-h-[42px] transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Đăng xuất
                  </button>
                </div>
              </>
            ) : (
              <Link
                to="/login"
                className="ch-btn-primary rounded-[6px] py-3 text-[13px] font-semibold flex items-center justify-center min-h-[44px]"
              >
                Đăng nhập / Đăng ký
              </Link>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
