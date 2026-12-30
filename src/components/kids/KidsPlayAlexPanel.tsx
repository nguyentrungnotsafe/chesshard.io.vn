import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  ListOrdered,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
import { Chessboard } from '../Chessboard';
import { sharedStockfish } from '../../engine/stockfishEngine';
import type { AIDifficulty, PieceColor, PieceType } from '../../types/chess';
import { AI_LEVELS } from '../../utils/constants';
import { classifyMoveSoundKind, playChessSound } from '../../utils/sound';
import coachAlexImg from '../../assets/images/coach_alex_avatar_1798644445865.jpg';

interface KidsAlexTier {
  id: 'easy' | 'fun' | 'challenge';
  label: string;
  description: string;
  difficulty: AIDifficulty;
}

const ALEX_TIERS: KidsAlexTier[] = [
  {
    id: 'easy',
    label: 'Dễ làm quen',
    description: 'Chú Alex đi thật nhẹ nhàng để con tự tin thử nước mới.',
    difficulty: AI_LEVELS[0],
  },
  {
    id: 'fun',
    label: 'Vui học',
    description: 'Ván cờ cân bằng hơn để con luyện quan sát và bắt quân.',
    difficulty: AI_LEVELS[2],
  },
  {
    id: 'challenge',
    label: 'Thử thách',
    description: 'Chú Alex sẽ tập trung hơn một chút, con cố lên nhé!',
    difficulty: AI_LEVELS[4],
  },
];

const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const KID_CAPTURE_LINES = [
  'Ôi hay quá! Con vừa bắt được quân của chú Alex rồi!',
  'Tinh mắt lắm! Con nhớ bảo vệ quân vừa ăn xong nhé.',
  'Tuyệt vời! Nước bắt quân rất dũng cảm.',
];

const KID_CHECK_LINES = [
  'Chiếu tướng! Nước đi thông minh quá, để chú Alex nghĩ cách đỡ nhé!',
  'Wow, chú Alex đang phải bảo vệ Vua rồi này!',
];

const ALEX_MOVE_LINES = [
  'Đến lượt con rồi! Hãy nhìn xem có quân nào chưa được bảo vệ không nhé.',
  'Chú Alex vừa đi xong. Con thử tìm một nước phát triển quân hoặc giữ trung tâm nào!',
  'Lượt của con đấy! Cứ bình tĩnh quan sát toàn bàn cờ nhé.',
];

const ALEX_CAPTURE_LINES = [
  'Ái chà, chú Alex vừa ăn một quân rồi! Con thử tìm cách phản công nhé.',
  'Đừng buồn nhé, con vẫn còn nhiều quân mạnh lắm! Tìm nước đáp trả nào.',
];

function pickRandom(lines: string[], seed: number): string {
  return lines[Math.abs(seed) % lines.length] ?? lines[0];
}

function getGameOutcomeMessage(chess: Chess, kidColor: PieceColor): { title: string; message: string; won: boolean } {
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    if (winner === kidColor) {
      return {
        title: 'Con đã chiếu hết chú Alex!',
        message: 'Hoan hô! Con chơi xuất sắc quá. Muốn thử cấp độ cao hơn hoặc chơi lại một ván mới không?',
        won: true,
      };
    }
    return {
      title: 'Hết ván rồi!',
      message: 'Con đã cố gắng rất tốt! Mỗi ván cờ giúp con giỏi hơn một chút. Bấm Ván mới để đấu lại với chú Alex nhé.',
      won: false,
    };
  }
  return {
    title: 'Ván cờ hòa!',
    message: 'Cả hai bên chơi rất ngang tài ngang sức! Con giỏi lắm.',
    won: false,
  };
}

export const KidsPlayAlexPanel: React.FC = () => {
  const [tierId, setTierId] = useState<KidsAlexTier['id']>('easy');
  const [kidColor, setKidColor] = useState<PieceColor>('w');
  const [fen, setFen] = useState<string>(INITIAL_FEN);
  const [sanMoves, setSanMoves] = useState<string[]>([]);
  const [uciMoves, setUciMoves] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [gameOver, setGameOver] = useState<{ title: string; message: string; won: boolean } | null>(null);
  const [alexText, setAlexText] = useState<string>(
    'Chào con! Hôm nay con muốn cầm quân Trắng hay quân Đen? Bắt đầu ván cờ vui vẻ cùng chú Alex nào!',
  );
  const [alexImgFailed, setAlexImgFailed] = useState(false);

  const gameRef = useRef<Chess>(new Chess());
  const sessionTokenRef = useRef(0);
  const movesEndRef = useRef<HTMLDivElement | null>(null);

  const activeTier = useMemo(
    () => ALEX_TIERS.find((t) => t.id === tierId) ?? ALEX_TIERS[0],
    [tierId],
  );

  const syncFromBoard = useCallback((last: { from: string; to: string } | null) => {
    const g = gameRef.current;
    setFen(g.fen());
    setSanMoves(g.history());
    const verbose = g.history({ verbose: true });
    setUciMoves(verbose.map((m) => `${m.from}${m.to}${m.promotion ?? ''}`));
    setLastMove(last);
  }, []);

  const triggerAlexReply = useCallback(
    async (token: number, tier: KidsAlexTier, playerSide: PieceColor) => {
      const g = gameRef.current;
      if (g.isGameOver() || g.turn() === playerSide) return;

      setThinking(true);
      try {
        // Small friendly pause so kids can see their own move land first
        await new Promise((r) => window.setTimeout(r, 380));
        if (sessionTokenRef.current !== token || g.isGameOver()) return;

        const result = await sharedStockfish.pickAiMove({
          fen: g.fen(),
          sideToMove: g.turn(),
          difficulty: tier.difficulty,
        });

        if (sessionTokenRef.current !== token) return;

        let uci = result.bestMove;
        const legal = g.moves({ verbose: true });
        if (legal.length === 0) return;

        let moved = null;
        if (uci && uci.length >= 4) {
          try {
            moved = g.move({
              from: uci.slice(0, 2),
              to: uci.slice(2, 4),
              promotion: (uci[4] as PieceType | undefined) ?? undefined,
            });
          } catch {
            moved = null;
          }
        }
        if (!moved) {
          const fallback = legal[0];
          moved = g.move(fallback);
        }
        if (!moved) return;

        syncFromBoard({ from: moved.from, to: moved.to });
        playChessSound(
          classifyMoveSoundKind({
            captured: moved.captured,
            flags: moved.flags,
            san: moved.san,
            inCheck: g.isCheck(),
          }),
          true,
        );

        if (g.isGameOver()) {
          const outcome = getGameOutcomeMessage(g, playerSide);
          setGameOver(outcome);
          setAlexText(outcome.message);
          playChessSound('gameover', true);
        } else if (g.isCheck()) {
          setAlexText('Chú Alex chiếu Vua của con rồi đấy! Con tìm cách bảo vệ Vua nhé.');
        } else if (moved.captured) {
          setAlexText(pickRandom(ALEX_CAPTURE_LINES, g.history().length));
        } else {
          setAlexText(pickRandom(ALEX_MOVE_LINES, g.history().length));
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'SEARCH_CANCELLED') return;
        if (sessionTokenRef.current !== token) return;
        // Fallback: pick a safe legal move if engine fails to load
        const legal = g.moves({ verbose: true });
        if (legal.length > 0 && g.turn() !== playerSide) {
          const picked = legal[Math.floor(Math.random() * legal.length)];
          const moved = g.move(picked);
          if (moved) {
            syncFromBoard({ from: moved.from, to: moved.to });
            setAlexText('Đến lượt con rồi! Mình tiếp tục vui chơi nhé.');
          }
        }
      } finally {
        if (sessionTokenRef.current === token) {
          setThinking(false);
        }
      }
    },
    [syncFromBoard],
  );

  const startNewGame = useCallback(
    (nextColor: PieceColor, nextTier: KidsAlexTier) => {
      sessionTokenRef.current += 1;
      const token = sessionTokenRef.current;
      sharedStockfish.stop();
      sharedStockfish.newGame();
      gameRef.current = new Chess();
      setKidColor(nextColor);
      setGameOver(null);
      setThinking(false);
      syncFromBoard(null);
      if (nextColor === 'w') {
        setAlexText(`Ván mới bắt đầu (${nextTier.label})! Con cầm quân Trắng, mời con đi nước đầu tiên nhé!`);
      } else {
        setAlexText(`Con cầm quân Đen (${nextTier.label}). Để chú Alex đi trước nhé!`);
        void triggerAlexReply(token, nextTier, nextColor);
      }
    },
    [syncFromBoard, triggerAlexReply],
  );

  useEffect(() => {
    return () => {
      sessionTokenRef.current += 1;
      sharedStockfish.stop();
    };
  }, []);

  useEffect(() => {
    movesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [sanMoves.length]);

  const handleKidMove = (move: { from: string; to: string; promotion?: PieceType }): boolean => {
    if (thinking || gameOver) return false;
    const g = gameRef.current;
    if (g.turn() !== kidColor) return false;

    let played;
    try {
      played = g.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion,
      });
    } catch {
      return false;
    }
    if (!played) return false;

    syncFromBoard({ from: played.from, to: played.to });
    playChessSound(
      classifyMoveSoundKind({
        captured: played.captured,
        flags: played.flags,
        san: played.san,
        inCheck: g.isCheck(),
      }),
      true,
    );

    if (g.isGameOver()) {
      const outcome = getGameOutcomeMessage(g, kidColor);
      setGameOver(outcome);
      setAlexText(outcome.message);
      playChessSound('gameover', true);
      return true;
    }

    if (g.isCheck()) {
      setAlexText(pickRandom(KID_CHECK_LINES, g.history().length));
    } else if (played.captured) {
      setAlexText(pickRandom(KID_CAPTURE_LINES, g.history().length));
    } else {
      setAlexText('Nước đi hay đấy! Để chú Alex suy nghĩ chút xíu nhé…');
    }

    const token = sessionTokenRef.current;
    void triggerAlexReply(token, activeTier, kidColor);
    return true;
  };

  const handleUndo = () => {
    const g = gameRef.current;
    if (g.history().length === 0) return;
    sessionTokenRef.current += 1;
    sharedStockfish.stop();
    setThinking(false);
    setGameOver(null);

    // Undo back to the kid's turn (typically 2 plies)
    g.undo();
    if (g.turn() !== kidColor && g.history().length > 0) {
      g.undo();
    }
    const hist = g.history({ verbose: true });
    const prev = hist.length > 0 ? hist[hist.length - 1] : null;
    syncFromBoard(prev ? { from: prev.from, to: prev.to } : null);
    setAlexText('Không sao đâu! Con thử đi lại một nước khác xem sao nhé.');
  };

  const handleSelectTier = (nextTier: KidsAlexTier) => {
    setTierId(nextTier.id);
    if (sanMoves.length === 0) {
      setAlexText(`Chú Alex chuyển sang mức "${nextTier.label}" rồi nhé. ${nextTier.description}`);
    } else {
      startNewGame(kidColor, nextTier);
    }
  };

  const currentTurn: PieceColor = gameRef.current.turn();

  const movePairs = useMemo(() => {
    const pairs: Array<{ num: number; w: string; b?: string }> = [];
    for (let i = 0; i < sanMoves.length; i += 2) {
      pairs.push({ num: i / 2 + 1, w: sanMoves[i], b: sanMoves[i + 1] });
    }
    return pairs;
  }, [sanMoves]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Left Zone: Board */}
      <section className="lg:col-span-7 flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#0F172A] leading-tight">
              Đấu cùng HLV Alex
            </h1>
            <p className="text-[13px] text-[#475569] tabular-nums">
              {activeTier.label}
              <span aria-hidden="true" className="mx-2 text-[#94A3B8]">·</span>
              Con cầm quân {kidColor === 'w' ? 'Trắng' : 'Đen'}
              <span aria-hidden="true" className="mx-2 text-[#94A3B8]">·</span>
              {gameOver
                ? 'Ván đã kết thúc'
                : thinking
                ? 'HLV Alex đang nghĩ…'
                : currentTurn === kidColor
                ? 'Đến lượt con'
                : 'Lượt HLV Alex'}
            </p>
          </div>
          <span className="text-[13px] font-medium text-[#0369A1] tabular-nums">
            {uciMoves.length} nước đi
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-[#DBEAFE] p-3 sm:p-5 flex flex-col items-center gap-4 shadow-sm">
          <div className="w-full max-w-[500px] mx-auto">
            <Chessboard
              fen={fen}
              orientation={kidColor}
              interactive={!thinking && !gameOver && currentTurn === kidColor}
              allowedColors={[kidColor]}
              lastMove={lastMove}
              boardTheme="arctic"
              pieceStyle="neo"
              showCoordinates
              showLegalMoves
              highlightLastMove
              autoQueen={false}
              animationSpeed="normal"
              sizeClassName="w-full aspect-square"
              onMove={handleKidMove}
            />
          </div>

          <div className="w-full max-w-[500px] flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={sanMoves.length === 0 || (sanMoves.length === 1 && kidColor === 'b')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-[13.5px] font-semibold transition-colors disabled:opacity-45 cursor-pointer min-h-[42px] whitespace-nowrap"
              >
                <Undo2 className="w-4 h-4" />
                Đi lại
              </button>
              <button
                type="button"
                onClick={() => startNewGame(kidColor, activeTier)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#334155] text-[13.5px] font-medium transition-colors cursor-pointer min-h-[42px] whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Ván mới
              </button>
            </div>

            <button
              type="button"
              onClick={() => startNewGame(kidColor === 'w' ? 'b' : 'w', activeTier)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-[13.5px] font-semibold transition-colors cursor-pointer min-h-[42px] whitespace-nowrap"
            >
              Đổi sang quân {kidColor === 'w' ? 'Đen' : 'Trắng'}
            </button>
          </div>
        </div>
      </section>

      {/* Right Zone: HLV Alex Coach Card, Level Selector, Move List */}
      <aside className="lg:col-span-5 flex flex-col gap-5">
        <div
          className={`rounded-2xl border p-5 sm:p-6 transition-colors bg-white shadow-sm ${
            gameOver?.won ? 'border-[#6EE7B7]' : 'border-[#DBEAFE]'
          }`}
        >
          <div className="flex items-center gap-4 pb-4 border-b border-[#EFF6FF]">
            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#EFF6FF] border border-[#BFDBFE] shrink-0 flex items-center justify-center">
              {alexImgFailed ? (
                <span className="text-lg font-bold text-[#0284C7]">AX</span>
              ) : (
                <img
                  src={coachAlexImg}
                  alt="HLV Alex"
                  referrerPolicy="no-referrer"
                  onError={() => setAlexImgFailed(true)}
                  className="w-full h-full object-cover object-top"
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[18px] font-bold text-[#0F172A] leading-tight">HLV Alex</p>
              <p className="text-[13px] text-[#0369A1] mt-0.5">
                {thinking ? 'Đang tính nước đi vui…' : `Chế độ: ${activeTier.label}`}
              </p>
            </div>
          </div>

          <div className="pt-4 space-y-3">
            {gameOver && (
              <div
                className={`inline-flex items-center gap-1.5 text-[13.5px] font-bold ${
                  gameOver.won ? 'text-[#059669]' : 'text-[#0369A1]'
                }`}
              >
                {gameOver.won ? <Trophy className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                {gameOver.title}
              </div>
            )}

            <p className="text-[15px] leading-[1.68] text-[#1E293B]">{alexText}</p>
          </div>
        </div>

        {/* Difficulty Selector */}
        <div className="bg-white rounded-2xl border border-[#DBEAFE] p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0284C7]" />
            <h2 className="text-[16px] font-bold text-[#0F172A]">Chọn mức độ chơi</h2>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {ALEX_TIERS.map((tier) => {
              const selected = tier.id === tierId;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => handleSelectTier(tier)}
                  className={`w-full text-left px-4 py-3 rounded-xl border transition-colors cursor-pointer min-h-[48px] ${
                    selected
                      ? 'bg-[#EFF6FF] border-[#38BDF8] text-[#0C4A6E]'
                      : 'bg-white border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#1E293B]'
                  }`}
                >
                  <p className="text-[14px] font-bold">{tier.label}</p>
                  <p className="text-[12.5px] text-[#475569] mt-0.5 leading-snug">
                    {tier.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Move History */}
        <div className="bg-white rounded-2xl border border-[#DBEAFE] p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2 pb-2 border-b border-[#EFF6FF]">
            <ListOrdered className="w-4 h-4 text-[#0284C7]" />
            <h2 className="text-[15px] font-bold text-[#0F172A]">Biên bản ván cờ</h2>
          </div>
          <div className="max-h-44 overflow-y-auto pr-1 text-[13px] font-mono-num">
            {movePairs.length === 0 ? (
              <p className="text-[#64748B] font-sans py-3">
                Chưa có nước đi nào. Chạm vào một quân cờ để bắt đầu nhé!
              </p>
            ) : (
              <div className="space-y-1">
                {movePairs.map((p) => (
                  <div
                    key={p.num}
                    className="grid grid-cols-12 items-center px-2 py-1 rounded-lg odd:bg-[#F8FAFC]"
                  >
                    <span className="col-span-2 text-[#64748B] tabular-nums">{p.num}.</span>
                    <span className="col-span-5 text-[#0F172A] font-medium">{p.w}</span>
                    <span className="col-span-5 text-[#334155] font-medium">{p.b ?? ''}</span>
                  </div>
                ))}
                <div ref={movesEndRef} />
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
