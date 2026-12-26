import React from 'react';
import { Award, BarChart3, Download, Home, RotateCcw, Volume2 } from 'lucide-react';
import type { SavedGame } from '../types/chess';
import {
  getAiCharacterByPlayerId,
  pickCharacterLine,
  type AICharacterLine,
} from '../utils/aiCharacters';
import { TERMINATION_LABELS_VI } from '../utils/constants';
import { AiCharacterAvatar } from './AiCharacterAvatar';

interface GameResultModalProps {
  game: SavedGame;
  onAnalyze: () => void;
  onRematch: () => void;
  onDownloadPgn: () => void;
  onHome: () => void;
  onPlayCharacterLine?: (line: AICharacterLine) => void;
}

export const GameResultModal: React.FC<GameResultModalProps> = ({
  game,
  onAnalyze,
  onRematch,
  onDownloadPgn,
  onHome,
  onPlayCharacterLine,
}) => {
  const isDraw = game.result === 'draw';
  const userWon =
    (game.userColor === 'w' && game.result === 'white_win') ||
    (game.userColor === 'b' && game.result === 'black_win');

  const headline = isDraw ? 'Hòa cờ' : userWon ? 'Chiến thắng' : 'Thất bại';
  const accentColor = isDraw ? 'text-[#CBB47E]' : userWon ? 'text-[#78C299]' : 'text-[#D67878]';
  const topBorder = isDraw
    ? 'border-t-[#CBB47E]'
    : userWon
    ? 'border-t-[#78C299]'
    : 'border-t-[#D67878]';
  const winnerLabel =
    game.result === 'white_win'
      ? `${game.whiteName} (Trắng)`
      : game.result === 'black_win'
      ? `${game.blackName} (Đen)`
      : 'Hòa';

  const opponentId = game.userColor === 'w' ? game.blackId : game.whiteId;
  const aiCharacter = game.mode === 'ai' ? getAiCharacterByPlayerId(opponentId) : null;
  const characterClosingLine = aiCharacter
    ? pickCharacterLine(
        aiCharacter,
        isDraw ? 'draw' : userWon ? 'playerWins' : 'characterWins',
        game.moveCount,
      )
    : null;

  const mins = Math.floor(game.durationSeconds / 60);
  const secs = game.durationSeconds % 60;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kết quả ván đấu"
    >
      <div
        className={`bg-[#0A0E16] border border-white/[0.1] border-t-2 ${topBorder} rounded-[8px] w-full max-w-md p-7 space-y-6`}
      >
        <div className="text-center space-y-2">
          {aiCharacter ? (
            <div className="flex justify-center">
              <AiCharacterAvatar character={aiCharacter} size={56} rounded="full" />
            </div>
          ) : (
            <Award className={`w-7 h-7 mx-auto ${accentColor}`} strokeWidth={1.5} />
          )}
          <h2 className={`font-display text-4xl font-semibold ${accentColor}`}>{headline}</h2>
          <p className="text-[13.5px] text-[#848E9E]">
            {TERMINATION_LABELS_VI[game.terminationReason] ?? game.terminationReason}
          </p>
          {aiCharacter && characterClosingLine?.text && (
            <div className="space-y-2 pt-1">
              <p className="text-[13px] text-[#B0B7C3] max-w-xs mx-auto leading-relaxed">
                “{characterClosingLine.text}”
              </p>
              {characterClosingLine.audioPublicPath && onPlayCharacterLine && (
                <button
                  type="button"
                  onClick={() => onPlayCharacterLine(characterClosingLine)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6BB0FF] hover:text-[#98C8FF] transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Nghe lại lời thoại</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-y-4 gap-x-6 py-5 border-t border-b border-white/[0.08] text-[13.5px]">
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#6E7786]">Người thắng</p>
            <p className="font-medium text-[#F2F0EC] truncate mt-1">{winnerLabel}</p>
          </div>
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#6E7786]">Tổng số nước</p>
            <p className="font-medium text-[#F2F0EC] tabular-nums mt-1">{game.moveCount} nước</p>
          </div>
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#6E7786]">Thời lượng</p>
            <p className="font-medium text-[#F2F0EC] tabular-nums mt-1">
              {mins}p {String(secs).padStart(2, '0')}s
            </p>
          </div>
          <div>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#6E7786]">Thay đổi ELO</p>
            <p className="font-medium tabular-nums text-[#F2F0EC] mt-1">
              {game.ranked && game.ratingChange !== undefined
                ? `${game.ratingChange >= 0 ? '+' : ''}${game.ratingChange}`
                : 'Không xếp hạng'}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onAnalyze}
            className="ch-btn-primary w-full rounded-[6px] py-3 text-[13.5px] font-semibold flex items-center justify-center gap-2 min-h-[44px]"
          >
            <BarChart3 className="w-4 h-4" />
            Phân tích ván đấu
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRematch}
              className="ch-btn-ghost rounded-[6px] py-2.5 text-[13px] font-medium flex items-center justify-center gap-1.5 min-h-[42px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Chơi lại
            </button>
            <button
              type="button"
              onClick={onDownloadPgn}
              className="ch-btn-ghost rounded-[6px] py-2.5 text-[13px] font-medium flex items-center justify-center gap-1.5 min-h-[42px]"
            >
              <Download className="w-3.5 h-3.5" />
              Tải PGN
            </button>
          </div>
          <button
            type="button"
            onClick={onHome}
            className="py-2 text-[13px] text-[#7D8696] hover:text-[#F2F0EC] flex items-center justify-center gap-1.5 transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            Về trang chủ
          </button>
        </div>
      </div>
    </div>
  );
};
