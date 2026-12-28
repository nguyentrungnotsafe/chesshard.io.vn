import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  Clock,
  Flag,
  Handshake,
  RotateCcw,
  RotateCw,
  Undo2,
} from 'lucide-react';
import { Chessboard } from '../components/Chessboard';
import { GameResultModal } from '../components/GameResultModal';
import { useApp } from '../context/AppContext';
import type {
  GameResult,
  PieceColor,
  PieceType,
  RecordedMove,
  SavedGame,
  TerminationReason,
  TimeControl,
} from '../types/chess';
import { TIME_CONTROLS } from '../utils/constants';
import { evaluateChessGameStatus } from '../utils/chessRules';
import { formatClock, playChessSound, preloadChessSounds } from '../utils/sound';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const PlayLocalPage: React.FC = () => {
  const { settings, firebaseUser, recordCompletedGame, showToast } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    if (settings.soundEnabled) {
      void preloadChessSounds();
    }
  }, [settings.soundEnabled]);

  const [inGame, setInGame] = useState(false);
  const [whiteName, setWhiteName] = useState('Người chơi Trắng');
  const [blackName, setBlackName] = useState('Người chơi Đen');
  const [timeControl, setTimeControl] = useState<TimeControl>(
    TIME_CONTROLS.find((t) => t.id === '10+0') ?? TIME_CONTROLS[7],
  );
  const [autoFlip, setAutoFlip] = useState(true);
  const [manualFlip, setManualFlip] = useState(false);

  const chessRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState(START_FEN);
  const [turn, setTurn] = useState<PieceColor>('w');
  const [moves, setMoves] = useState<RecordedMove[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [whiteMs, setWhiteMs] = useState(600000);
  const [blackMs, setBlackMs] = useState(600000);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [completedGame, setCompletedGame] = useState<SavedGame | null>(null);
  const [canClaimThreefold, setCanClaimThreefold] = useState(false);
  const [canClaimFiftyMove, setCanClaimFiftyMove] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'resign' | 'draw' | null>(null);
  const lowTimePlayedRef = useRef<{ w: boolean; b: boolean }>({ w: false, b: false });

  const finishGame = useCallback(
    (result: GameResult, reason: TerminationReason) => {
      const chess = chessRef.current;
      const now = Date.now();
      const saved: SavedGame = {
        id: `local_${now}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId: firebaseUser?.uid ?? 'local',
        mode: 'local',
        ranked: false,
        category: timeControl.category,
        timeControlLabel: timeControl.label,
        initialSeconds: timeControl.initialSeconds,
        incrementSeconds: timeControl.incrementSeconds,
        whiteId: 'local_w',
        whiteName: whiteName.trim() || 'Người chơi Trắng',
        blackId: 'local_b',
        blackName: blackName.trim() || 'Người chơi Đen',
        userColor: 'w',
        result,
        terminationReason: reason,
        initialFen: START_FEN,
        finalFen: chess.fen(),
        pgn: chess.pgn({ maxWidth: 80 }),
        moves,
        moveCount: chess.history().length,
        durationSeconds: Math.max(1, Math.round((now - startedAt) / 1000)),
        hasAnalysis: false,
        createdAt: now,
      };
      setCompletedGame(saved);
      playChessSound('gameover', settings.soundEnabled);
      recordCompletedGame(saved).catch(() => {});
    },
    [
      blackName,
      firebaseUser?.uid,
      moves,
      recordCompletedGame,
      settings.soundEnabled,
      startedAt,
      timeControl,
      whiteName,
    ],
  );

  const startGame = () => {
    const fresh = new Chess();
    chessRef.current = fresh;
    const initMs = timeControl.initialSeconds * 1000;
    setFen(fresh.fen());
    setTurn('w');
    setMoves([]);
    setLastMove(null);
    setWhiteMs(initMs);
    setBlackMs(initMs);
    setStartedAt(Date.now());
    setCompletedGame(null);
    setManualFlip(false);
    setCanClaimThreefold(false);
    setCanClaimFiftyMove(false);
    setConfirmAction(null);
    lowTimePlayedRef.current = { w: false, b: false };
    setInGame(true);
  };

  // Clocks tick when game active and timed
  useEffect(() => {
    if (!inGame || completedGame || timeControl.initialSeconds <= 0) return;
    const id = window.setInterval(() => {
      if (turn === 'w') {
        setWhiteMs((prev) => {
          const next = Math.max(0, prev - 200);
          if (next <= 10000 && next > 0 && !lowTimePlayedRef.current.w) {
            lowTimePlayedRef.current.w = true;
            playChessSound('lowtime', settings.soundEnabled);
          }
          if (next === 0) {
            window.clearInterval(id);
            finishGame('black_win', 'timeout');
          }
          return next;
        });
      } else {
        setBlackMs((prev) => {
          const next = Math.max(0, prev - 200);
          if (next <= 10000 && next > 0 && !lowTimePlayedRef.current.b) {
            lowTimePlayedRef.current.b = true;
            playChessSound('lowtime', settings.soundEnabled);
          }
          if (next === 0) {
            window.clearInterval(id);
            finishGame('white_win', 'timeout');
          }
          return next;
        });
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [completedGame, finishGame, inGame, settings.soundEnabled, timeControl.initialSeconds, turn]);

  const handleMove = (req: { from: string; to: string; promotion?: PieceType }) => {
    if (!inGame || completedGame) return false;
    const chess = chessRef.current;
    const fenBefore = chess.fen();
    let resultMove;
    try {
      resultMove = chess.move({
        from: req.from,
        to: req.to,
        promotion: req.promotion,
      });
    } catch {
      return false;
    }
    if (!resultMove) return false;

    const fenAfter = chess.fen();
    const rec: RecordedMove = {
      ply: chess.history().length,
      san: resultMove.san,
      uci: `${resultMove.from}${resultMove.to}${resultMove.promotion ?? ''}`,
      from: resultMove.from,
      to: resultMove.to,
      color: resultMove.color,
      piece: resultMove.piece,
      captured: resultMove.captured,
      promotion: resultMove.promotion as PieceType | undefined,
      fenBefore,
      fenAfter,
      timestampMs: Date.now(),
    };

    // Add increment
    if (timeControl.incrementSeconds > 0 && timeControl.initialSeconds > 0) {
      const incMs = timeControl.incrementSeconds * 1000;
      if (resultMove.color === 'w') setWhiteMs((v) => v + incMs);
      else setBlackMs((v) => v + incMs);
    }

    setMoves((prev) => [...prev, rec]);
    setLastMove({ from: resultMove.from, to: resultMove.to });
    setFen(fenAfter);
    setTurn(chess.turn());

    if (chess.inCheck()) playChessSound('check', settings.soundEnabled);
    else if (resultMove.san.includes('O-O')) playChessSound('castle', settings.soundEnabled);
    else if (resultMove.captured) playChessSound('capture', settings.soundEnabled);
    else playChessSound('move', settings.soundEnabled);

    const status = evaluateChessGameStatus(chess);
    setCanClaimThreefold(status.canClaimThreefold);
    setCanClaimFiftyMove(status.canClaimFiftyMove);
    if (status.ended && status.reason) {
      const gameRes: GameResult =
        status.winner === 'w' ? 'white_win' : status.winner === 'b' ? 'black_win' : 'draw';
      finishGame(gameRes, status.reason);
    }
    return true;
  };

  const handleUndo = () => {
    if (completedGame || moves.length === 0) return;
    const chess = chessRef.current;
    chess.undo();
    const nextMoves = moves.slice(0, -1);
    setMoves(nextMoves);
    setFen(chess.fen());
    setTurn(chess.turn());
    const last = nextMoves[nextMoves.length - 1];
    setLastMove(last ? { from: last.from, to: last.to } : null);
    const status = evaluateChessGameStatus(chess);
    setCanClaimThreefold(status.canClaimThreefold);
    setCanClaimFiftyMove(status.canClaimFiftyMove);
    showToast('Đã hoàn tác 1 nước đi.', 'info');
  };

  const handleResign = () => {
    if (settings.confirmResign && confirmAction !== 'resign') {
      setConfirmAction('resign');
      return;
    }
    setConfirmAction(null);
    finishGame(turn === 'w' ? 'black_win' : 'white_win', 'resignation');
  };

  const handleAgreeDraw = () => {
    if (settings.confirmDraw && confirmAction !== 'draw') {
      setConfirmAction('draw');
      return;
    }
    setConfirmAction(null);
    finishGame('draw', 'draw_agreement');
  };

  const downloadPgn = () => {
    if (!completedGame) return;
    const blob = new Blob([completedGame.pgn || ''], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chesshard-local-${completedGame.id}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const orientation: PieceColor = autoFlip
    ? manualFlip
      ? turn === 'w'
        ? 'b'
        : 'w'
      : turn
    : manualFlip
    ? 'b'
    : 'w';

  const topColor: PieceColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation;

  const movePairs: { num: number; w?: RecordedMove; b?: RecordedMove }[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    movePairs.push({ num: i / 2 + 1, w: moves[i], b: moves[i + 1] });
  }

  if (!inGame) {
    return (
      <div className="max-w-3xl space-y-10">
        <header className="space-y-2 pb-7 border-b border-white/[0.08]">
          <p className="text-[11px] uppercase tracking-[0.24em] text-[#6E7786]">
            Đối kháng trực tiếp
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F2F0EC] leading-[1.08]">
            Hai kỳ thủ cùng máy
          </h1>
          <p className="text-[13.5px] text-[#848E9E]">
            Thi đấu trực tiếp trên một thiết bị duy nhất với đồng hồ bấm giờ và đầy đủ luật quốc tế FIDE.
          </p>
        </header>

        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
            <div className="space-y-1.5">
              <label
                htmlFor="local-white-name"
                className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696]"
              >
                Quân Trắng
              </label>
              <input
                id="local-white-name"
                type="text"
                value={whiteName}
                onChange={(e) => setWhiteName(e.target.value)}
                maxLength={40}
                className="ch-input-minimal w-full py-2.5 text-[15px] min-h-[44px]"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="local-black-name"
                className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696]"
              >
                Quân Đen
              </label>
              <input
                id="local-black-name"
                type="text"
                value={blackName}
                onChange={(e) => setBlackName(e.target.value)}
                maxLength={40}
                className="ch-input-minimal w-full py-2.5 text-[15px] min-h-[44px]"
              />
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#6BB0FF]" />
              Chọn thời gian
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {TIME_CONTROLS.map((tc) => {
                const active = tc.id === timeControl.id;
                return (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => setTimeControl(tc)}
                    className={`rounded-[6px] px-2 py-2.5 text-[12.5px] font-medium border transition-colors min-h-[42px] ${
                      active
                        ? 'bg-[#101A2C] border-[#4092FF] text-[#F2F0EC]'
                        : 'bg-[#0A0E16] border-white/[0.08] text-[#848E9E] hover:text-[#F2F0EC]'
                    }`}
                  >
                    {tc.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 py-4 border-t border-b border-white/[0.08] cursor-pointer">
            <div>
              <p className="text-[14px] font-medium text-[#F2F0EC]">Tự động xoay bàn cờ</p>
              <p className="text-[12.5px] text-[#7D8696]">
                Xoay bàn cờ về phía kỳ thủ đang đến lượt đi
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoFlip}
              onChange={(e) => setAutoFlip(e.target.checked)}
              className="w-4 h-4 accent-[#1D72F3]"
            />
          </label>

          <button
            type="button"
            onClick={startGame}
            className="ch-btn-primary rounded-[6px] px-8 py-3.5 text-[13.5px] font-semibold tracking-[0.02em] min-h-[48px]"
          >
            Bắt đầu ván đấu
          </button>
        </div>
      </div>
    );
  }

  const renderPlayerBar = (color: PieceColor) => {
    const isTurn = turn === color && !completedGame;
    const ms = color === 'w' ? whiteMs : blackMs;
    const name = color === 'w' ? whiteName || 'Người chơi Trắng' : blackName || 'Người chơi Đen';
    const isLow = timeControl.initialSeconds > 0 && ms <= 15000;
    return (
      <div
        className={`flex items-center justify-between rounded-[6px] px-4 py-2.5 border transition-colors ${
          isTurn ? 'bg-[#101A2C] border-[#4092FF]/60' : 'bg-[#0A0E16] border-white/[0.08]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-3 h-3 rounded-full shrink-0 border ${
              color === 'w' ? 'bg-[#F2F0EC] border-white/60' : 'bg-[#0A0E16] border-white/35'
            }`}
          />
          <span className="text-[14px] font-medium text-[#F2F0EC] truncate">{name}</span>
          <span className="text-[12px] text-[#7D8696] shrink-0">
            · {color === 'w' ? 'Trắng' : 'Đen'}
          </span>
        </div>
        <span
          className={`font-mono-num text-base font-medium px-2.5 py-0.5 rounded-[4px] ${
            timeControl.initialSeconds <= 0
              ? 'text-[#7D8696] text-xs'
              : isLow
              ? 'bg-[#211013] text-[#EBA3A3]'
              : isTurn
              ? 'text-[#F2F0EC]'
              : 'text-[#7D8696]'
          }`}
        >
          {timeControl.initialSeconds > 0 ? formatClock(ms) : '∞'}
        </span>
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,600px)_1fr] gap-6 items-start">
      <div className="ch-board-fit space-y-2.5 mx-auto">
        {renderPlayerBar(topColor)}
        <Chessboard
          fen={fen}
          orientation={orientation}
          interactive={!completedGame}
          allowedColors={[turn]}
          lastMove={lastMove}
          boardTheme={settings.boardTheme}
          pieceStyle={settings.pieceStyle}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={settings.showLegalMoves}
          highlightLastMove={settings.highlightLastMove}
          autoQueen={settings.autoQueen}
          animationSpeed={settings.animationSpeed}
          onMove={handleMove}
        />
        {renderPlayerBar(bottomColor)}
      </div>

      <div className="ch-card p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
          <div>
            <h2 className="text-base font-bold text-[#F8FAFC]">Đấu tại máy</h2>
            <p className="text-xs text-[#94A3B8]">
              {timeControl.label} · Lượt của {turn === 'w' ? 'Trắng' : 'Đen'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setManualFlip((v) => !v)}
            aria-label="Xoay bàn cờ"
            className="rounded-lg p-2.5 bg-[#0B1120] border border-[#1E293B] hover:border-[#168BFF] text-[#94A3B8] hover:text-white min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>

        <div className="h-[260px] overflow-y-auto rounded-xl bg-[#0B1120] border border-[#1E293B] p-3">
          {movePairs.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-8">Chưa có nước đi nào.</p>
          ) : (
            <div className="space-y-1 font-mono text-xs tabular-nums">
              {movePairs.map((pair) => (
                <div key={pair.num} className="grid grid-cols-[36px_1fr_1fr] gap-2 px-2 py-1 rounded hover:bg-[#101827]">
                  <span className="text-[#64748B]">{pair.num}.</span>
                  <span className="text-[#F8FAFC]">{pair.w?.san ?? ''}</span>
                  <span className="text-[#CBD5E1]">{pair.b?.san ?? ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {(canClaimThreefold || canClaimFiftyMove) && !completedGame && (
          <div className="rounded-xl bg-[#0066FF]/10 border border-[#168BFF]/40 p-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#E2E8F0]">
              {canClaimThreefold
                ? 'Đủ điều kiện yêu cầu hòa do lặp lại thế cờ 3 lần.'
                : 'Đủ điều kiện yêu cầu hòa theo luật 50 nước.'}
            </p>
            <button
              type="button"
              onClick={() =>
                finishGame('draw', canClaimThreefold ? 'threefold_repetition' : 'fifty_move_rule')
              }
              className="rounded-lg bg-[#0066FF] px-3 py-1.5 text-xs font-semibold text-white min-h-[36px]"
            >
              Yêu cầu hòa
            </button>
          </div>
        )}

        {confirmAction && (
          <div className="rounded-xl bg-[#0B1120] border border-amber-500/40 p-3 flex items-center justify-between gap-3">
            <p className="text-xs text-[#F8FAFC]">
              {confirmAction === 'resign'
                ? `${turn === 'w' ? 'Trắng' : 'Đen'} xác nhận đầu hàng?`
                : 'Xác nhận hai bên đồng ý hòa?'}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg px-3 py-1.5 text-xs text-[#94A3B8] hover:text-white border border-[#1E293B]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={confirmAction === 'resign' ? handleResign : handleAgreeDraw}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white"
              >
                Xác nhận
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={moves.length === 0 || Boolean(completedGame)}
            className="rounded-xl py-2.5 px-3 text-xs font-semibold bg-[#0B1120] border border-[#1E293B] hover:border-[#168BFF] disabled:opacity-40 text-[#F8FAFC] flex items-center justify-center gap-1.5 min-h-[44px]"
          >
            <Undo2 className="w-4 h-4" />
            Hoàn tác
          </button>
          <button
            type="button"
            onClick={handleAgreeDraw}
            disabled={Boolean(completedGame)}
            className="rounded-xl py-2.5 px-3 text-xs font-semibold bg-[#0B1120] border border-[#1E293B] hover:border-[#168BFF] disabled:opacity-40 text-[#F8FAFC] flex items-center justify-center gap-1.5 min-h-[44px]"
          >
            <Handshake className="w-4 h-4" />
            Thỏa thuận hòa
          </button>
          <button
            type="button"
            onClick={handleResign}
            disabled={Boolean(completedGame)}
            className="rounded-xl py-2.5 px-3 text-xs font-semibold bg-[#0B1120] border border-red-500/40 hover:bg-red-500/15 disabled:opacity-40 text-red-400 flex items-center justify-center gap-1.5 min-h-[44px]"
          >
            <Flag className="w-4 h-4" />
            Đầu hàng
          </button>
          <button
            type="button"
            onClick={() => setInGame(false)}
            className="rounded-xl py-2.5 px-3 text-xs font-semibold bg-[#0B1120] border border-[#1E293B] hover:border-[#168BFF] text-[#94A3B8] hover:text-white flex items-center justify-center gap-1.5 min-h-[44px]"
          >
            <RotateCcw className="w-4 h-4" />
            Thiết lập lại
          </button>
        </div>
      </div>

      {completedGame && (
        <GameResultModal
          game={completedGame}
          onAnalyze={() =>
            navigate(`/analysis?gameId=${encodeURIComponent(completedGame.id)}&autoAnalyze=1`, {
              state: { pgn: completedGame.pgn, gameId: completedGame.id },
            })
          }
          onRematch={startGame}
          onDownloadPgn={downloadPgn}
          onHome={() => navigate('/')}
        />
      )}
    </div>
  );
};
