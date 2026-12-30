import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  Lightbulb,
  Puzzle,
  RotateCcw,
  Star,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { Chessboard, type BoardArrow } from '../components/Chessboard';
import { ChessKidsIntro } from '../components/kids/ChessKidsIntro';
import { KidsPlayAlexPanel } from '../components/kids/KidsPlayAlexPanel';
import { KidsPlayOnlinePanel } from '../components/kids/KidsPlayOnlinePanel';
import {
  KIDS_PUZZLES,
  KIDS_STAGES,
  loadKidsProgress,
  saveKidsProgress,
  type KidsProgress,
  type KidsPuzzle,
  type KidsStageId,
} from '../data/kidsPuzzles';
import type { PieceType } from '../types/chess';
import { classifyMoveSoundKind, playChessSound, preloadChessSounds } from '../utils/sound';
import coachAlexImg from '../assets/images/coach_alex_avatar_1798644445865.jpg';

type PuzzleStatus = 'solving' | 'retry' | 'solved';
type KidsMode = 'puzzles' | 'alex' | 'online';

const KIDS_MODES: Array<{ id: KidsMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'puzzles', label: 'Giải đố', icon: Puzzle },
  { id: 'alex', label: 'Đấu HLV Alex', icon: Swords },
  { id: 'online', label: 'Đấu bạn bè', icon: Users },
];

const TOTAL_STARS = KIDS_PUZZLES.reduce((sum, p) => sum + p.stars, 0);

const KidsKnightMark: React.FC = () => (
  <svg viewBox="0 0 28 28" className="w-7 h-7 shrink-0" aria-hidden="true">
    <rect width="28" height="28" rx="8" fill="#0284C7" />
    <path
      d="M17.5 6.8c-1.4-.4-2.8.1-3.8 1.2l-.9-.8-.8 1.4-2.1 1.7c-.5.4-.6 1.1-.3 1.7l.7 1.2c.3.5.9.7 1.5.5l1.3-.4-.6 2.1-3.3 4.3h10.2l-.4-2.2c.8-1.4 1.3-3.1 1.3-4.9 0-2.6-1-4.8-2.8-5.8Z"
      fill="#FFFFFF"
    />
    <rect x="8.2" y="20.6" width="11.6" height="2" rx="1" fill="#BAE6FD" />
  </svg>
);

export const ChessKidsPage: React.FC = () => {
  const [showIntro, setShowIntro] = useState(true);
  const [mode, setMode] = useState<KidsMode>('puzzles');
  const [progress, setProgress] = useState<KidsProgress>(() => loadKidsProgress());
  const [activeIndex, setActiveIndex] = useState<number>(() => {
    const saved = loadKidsProgress();
    const firstUnsolved = KIDS_PUZZLES.findIndex((p) => !saved.solvedIds.includes(p.id));
    return firstUnsolved >= 0 ? firstUnsolved : 0;
  });
  const [fen, setFen] = useState<string>(KIDS_PUZZLES[0].fen);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<PuzzleStatus>('solving');
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [usedSolution, setUsedSolution] = useState(false);
  const [alexText, setAlexText] = useState<string>(KIDS_PUZZLES[0].alexIntro);
  const [alexImgFailed, setAlexImgFailed] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  const handleIntroDone = useCallback(() => {
    setShowIntro(false);
  }, []);

  const puzzle: KidsPuzzle = KIDS_PUZZLES[activeIndex] ?? KIDS_PUZZLES[0];
  const activeStage: KidsStageId = puzzle.stage;

  const stagePuzzles = useMemo(
    () => KIDS_PUZZLES.filter((p) => p.stage === activeStage),
    [activeStage],
  );

  const totalEarnedStars = useMemo(
    () => Object.values(progress.starsById).reduce((sum, s) => sum + (Number(s) || 0), 0),
    [progress.starsById],
  );

  const allCompleted = progress.solvedIds.length >= KIDS_PUZZLES.length;

  useEffect(() => {
    preloadChessSounds();
    const prevTitle = document.title;
    document.title = 'ChessKids — Học cờ vua vui cùng HLV Alex';
    return () => {
      document.title = prevTitle;
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    setFen(puzzle.fen);
    setLastMove(null);
    setStatus('solving');
    setHintLevel(0);
    setUsedSolution(false);
    setAlexText(puzzle.alexIntro);
  }, [puzzle]);

  const arrows: BoardArrow[] = useMemo(() => {
    if (status === 'solved') {
      return [{ ...puzzle.solutionArrow, color: puzzle.solutionArrow.color ?? '#059669' }];
    }
    if (hintLevel >= 2) {
      return [{ ...puzzle.solutionArrow, color: puzzle.solutionArrow.color ?? '#059669' }];
    }
    if (hintLevel === 1) {
      return [{ ...puzzle.hintArrow, color: puzzle.hintArrow.color ?? '#0284C7' }];
    }
    return [];
  }, [hintLevel, puzzle.hintArrow, puzzle.solutionArrow, status]);

  const selectPuzzleById = (id: string) => {
    const idx = KIDS_PUZZLES.findIndex((p) => p.id === id);
    if (idx >= 0) setActiveIndex(idx);
  };

  const handleSelectStage = (stageId: KidsStageId) => {
    const firstInStage = KIDS_PUZZLES.findIndex(
      (p) => p.stage === stageId && !progress.solvedIds.includes(p.id),
    );
    const fallbackIdx = KIDS_PUZZLES.findIndex((p) => p.stage === stageId);
    setActiveIndex(firstInStage >= 0 ? firstInStage : Math.max(0, fallbackIdx));
  };

  const handleMove = (move: { from: string; to: string; promotion?: PieceType }): boolean => {
    if (status === 'solved') return false;
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    const game = new Chess(puzzle.fen);
    let played;
    try {
      played = game.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion,
      });
    } catch {
      return false;
    }
    if (!played) return false;

    const uci = `${played.from}${played.to}${played.promotion ?? ''}`;
    setFen(game.fen());
    setLastMove({ from: played.from, to: played.to });

    playChessSound(
      classifyMoveSoundKind({
        captured: played.captured,
        flags: played.flags,
        san: played.san,
        inCheck: game.isCheck(),
      }),
      true,
    );

    const isCorrect =
      puzzle.acceptedMoves.includes(uci) ||
      (puzzle.stage === 'checkmate' && game.isCheckmate());

    if (isCorrect) {
      setStatus('solved');
      setHintLevel(2);
      setAlexText(puzzle.alexExplain);

      const earnedStars = usedSolution ? Math.max(1, puzzle.stars - 1) : puzzle.stars;
      setProgress((prev) => {
        const nextSolved = prev.solvedIds.includes(puzzle.id)
          ? prev.solvedIds
          : [...prev.solvedIds, puzzle.id];
        const nextStars = Math.max(prev.starsById[puzzle.id] ?? 0, earnedStars);
        const updated: KidsProgress = {
          solvedIds: nextSolved,
          starsById: { ...prev.starsById, [puzzle.id]: nextStars },
        };
        saveKidsProgress(updated);
        return updated;
      });
    } else {
      setStatus('retry');
      setAlexText(puzzle.alexRetry);
      resetTimerRef.current = window.setTimeout(() => {
        setFen(puzzle.fen);
        setLastMove(null);
        setStatus('solving');
        resetTimerRef.current = null;
      }, 900);
    }

    return true;
  };

  const handleHint = () => {
    if (status === 'solved') return;
    setHintLevel(1);
    setAlexText(puzzle.alexHint);
  };

  const handleShowSolution = () => {
    if (status === 'solved') return;
    setHintLevel(2);
    setUsedSolution(true);
    setAlexText(`Chú Alex chỉ đường màu xanh lá trên bàn cờ nhé! ${puzzle.alexHint}`);
  };

  const handleResetPuzzle = () => {
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    setFen(puzzle.fen);
    setLastMove(null);
    setStatus('solving');
    setHintLevel(0);
    setAlexText(puzzle.alexIntro);
  };

  const handleNextPuzzle = () => {
    setActiveIndex((prev) => (prev + 1) % KIDS_PUZZLES.length);
  };

  const handleResetAllProgress = () => {
    const empty: KidsProgress = { solvedIds: [], starsById: {} };
    saveKidsProgress(empty);
    setProgress(empty);
    setActiveIndex(0);
    handleResetPuzzle();
  };

  const activeStageMeta = KIDS_STAGES.find((s) => s.id === activeStage) ?? KIDS_STAGES[0];
  const isSolvedBefore = progress.solvedIds.includes(puzzle.id);

  return (
    <div className="min-h-[100dvh] bg-[#F3F8FF] text-[#0F172A] flex flex-col">
      {showIntro && <ChessKidsIntro onDone={handleIntroDone} />}

      {/* Clean 3-zone standalone white-and-blue header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#DBEAFE] pt-[env(safe-area-inset-top)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setMode('puzzles')}
            className="inline-flex items-center gap-2.5 text-[18px] font-bold tracking-tight text-[#0C4A6E] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KidsKnightMark />
            <span>ChessKids</span>
          </button>

          <nav aria-label="Chế độ ChessKids" className="hidden md:flex items-center gap-6">
            {KIDS_MODES.map((item) => {
              const Icon = item.icon;
              const active = item.id === mode;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`inline-flex items-center gap-1.5 text-[14px] font-semibold whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0284C7] text-[#0284C7]'
                      : 'border-transparent text-[#475569] hover:text-[#0C4A6E]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#BFDBFE] bg-[#F0F9FF] text-[#0369A1] hover:bg-[#E0F2FE] text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Về ChessHard</span>
          </Link>
        </div>

        {/* Mobile mode tabs */}
        <div className="md:hidden border-t border-[#E0F2FE] px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {KIDS_MODES.map((item) => {
            const Icon = item.icon;
            const active = item.id === mode;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`flex-1 min-w-fit inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[38px] ${
                  active
                    ? 'bg-[#0284C7] text-white'
                    : 'bg-[#F0F9FF] text-[#334155] hover:bg-[#E0F2FE]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-12">
        {mode === 'alex' ? (
          <KidsPlayAlexPanel />
        ) : mode === 'online' ? (
          <KidsPlayOnlinePanel onSwitchToAlex={() => setMode('alex')} />
        ) : (
        <div className="space-y-5">
          {/* Puzzle Stage Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {KIDS_STAGES.map((stage) => {
              const active = stage.id === activeStage;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => handleSelectStage(stage.id)}
                  className={`px-4 py-2 rounded-xl text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[40px] border ${
                    active
                      ? 'bg-[#0284C7] border-[#0284C7] text-white'
                      : 'bg-white border-[#DBEAFE] text-[#334155] hover:bg-[#EFF6FF] hover:text-[#0C4A6E]'
                  }`}
                >
                  {stage.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Zone: Interactive Sky-Blue & Ivory Chessboard */}
          <section className="lg:col-span-7 flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#0F172A] leading-tight text-balance">
                  {puzzle.title}
                </h1>
                <p className="text-[13px] text-[#475569] tabular-nums">
                  Bài {puzzle.order}/{KIDS_PUZZLES.length}
                  <span aria-hidden="true" className="mx-2 text-[#94A3B8]">·</span>
                  {puzzle.difficultyLabel}
                  <span aria-hidden="true" className="mx-2 text-[#94A3B8]">·</span>
                  {puzzle.stars} sao
                  <span aria-hidden="true" className="mx-2 text-[#94A3B8]">·</span>
                  Lượt quân Trắng
                </p>
              </div>

              {isSolvedBefore && status !== 'solved' && (
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#059669]">
                  <CheckCircle2 className="w-4 h-4" />
                  Đã giải xong
                </span>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#DBEAFE] p-3 sm:p-5 flex flex-col items-center gap-4 shadow-sm">
              <div className="w-full max-w-[500px] mx-auto">
                <Chessboard
                  fen={fen}
                  orientation={puzzle.playerColor}
                  interactive={status !== 'solved'}
                  allowedColors={[puzzle.playerColor]}
                  lastMove={lastMove}
                  arrows={arrows}
                  boardTheme="arctic"
                  pieceStyle="neo"
                  showCoordinates
                  showLegalMoves
                  highlightLastMove
                  autoQueen={false}
                  animationSpeed="normal"
                  sizeClassName="w-full aspect-square"
                  onMove={handleMove}
                />
              </div>

              {/* Action controls */}
              <div className="w-full max-w-[500px] flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleHint}
                    disabled={status === 'solved'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-[13.5px] font-semibold transition-colors disabled:opacity-45 cursor-pointer min-h-[42px] whitespace-nowrap"
                  >
                    <Lightbulb className="w-4 h-4" />
                    Gợi ý
                  </button>
                  <button
                    type="button"
                    onClick={handleShowSolution}
                    disabled={status === 'solved'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#334155] text-[13.5px] font-medium transition-colors disabled:opacity-45 cursor-pointer min-h-[42px] whitespace-nowrap"
                  >
                    <Eye className="w-4 h-4" />
                    Chỉ cách giải
                  </button>
                  <button
                    type="button"
                    onClick={handleResetPuzzle}
                    aria-label="Làm lại bài này"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#475569] text-[13.5px] font-medium transition-colors cursor-pointer min-h-[42px] whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Làm lại
                  </button>
                </div>

                {status === 'solved' && (
                  <button
                    type="button"
                    onClick={handleNextPuzzle}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-[13.5px] font-semibold transition-colors cursor-pointer min-h-[42px] whitespace-nowrap"
                  >
                    {activeIndex + 1 < KIDS_PUZZLES.length ? 'Bài tiếp theo' : 'Chơi lại bài 1'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Right Zone: HLV Alex Teaching Deck & Lesson Map */}
          <aside className="lg:col-span-5 flex flex-col gap-5">
            {/* HLV Alex Card */}
            <div
              className={`rounded-2xl border p-5 sm:p-6 transition-colors bg-white shadow-sm ${
                status === 'solved'
                  ? 'border-[#6EE7B7]'
                  : status === 'retry'
                  ? 'border-[#FCD34D]'
                  : 'border-[#DBEAFE]'
              }`}
            >
              <div className="flex items-center gap-4 pb-4 border-b border-[#EFF6FF]">
                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#EFF6FF] border border-[#BFDBFE] shrink-0 flex items-center justify-center">
                  {alexImgFailed ? (
                    <span className="text-lg font-bold text-[#0284C7]">AX</span>
                  ) : (
                    <img
                      src={coachAlexImg}
                      alt="HLV Alex — Huấn luyện viên cờ vua thiếu nhi"
                      referrerPolicy="no-referrer"
                      onError={() => setAlexImgFailed(true)}
                      className="w-full h-full object-cover object-top"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[18px] font-bold text-[#0F172A] leading-tight">HLV Alex</p>
                  <p className="text-[13px] text-[#0369A1] mt-0.5">
                    Mục tiêu: {puzzle.alexGoalShort}
                  </p>
                </div>
              </div>

              <div className="pt-4 space-y-3">
                {status === 'solved' && (
                  <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#059669]">
                    <CheckCircle2 className="w-4 h-4" />
                    Chính xác! Con nhận được {usedSolution ? Math.max(1, puzzle.stars - 1) : puzzle.stars} sao
                  </div>
                )}
                {status === 'retry' && (
                  <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#B45309]">
                    <Lightbulb className="w-4 h-4" />
                    Thử lại một chút nhé
                  </div>
                )}

                <p className="text-[15px] leading-[1.68] text-[#1E293B]">
                  {alexText}
                </p>

                {hintLevel > 0 && status !== 'solved' && (
                  <p className="text-[12.5px] text-[#475569] pt-1">
                    {hintLevel === 1
                      ? 'Mũi tên xanh dương trên bàn cờ đang gợi ý hướng đi.'
                      : 'Mũi tên xanh lá trên bàn cờ chỉ đúng nước cần đi.'}
                  </p>
                )}
              </div>
            </div>

            {/* Progress Summary (Unboxed clean ledger) */}
            <div className="bg-white rounded-2xl border border-[#DBEAFE] p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#EFF6FF]">
                <div>
                  <p className="text-[13px] font-medium text-[#475569]">Tiến độ của con</p>
                  <p className="text-[20px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                    {progress.solvedIds.length}/{KIDS_PUZZLES.length} bài hoàn thành
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[13px] font-medium text-[#475569]">Sao đạt được</p>
                  <p className="text-[20px] font-bold text-[#0284C7] inline-flex items-center gap-1 tabular-nums mt-0.5">
                    <Star className="w-4 h-4 fill-[#F59E0B] text-[#F59E0B]" />
                    {totalEarnedStars}/{TOTAL_STARS}
                  </p>
                </div>
              </div>

              <div className="w-full h-2.5 rounded-full bg-[#E0F2FE] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0284C7] transition-all duration-300"
                  style={{ width: `${Math.round((progress.solvedIds.length / KIDS_PUZZLES.length) * 100)}%` }}
                />
              </div>

              {allCompleted && (
                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-[13.5px] font-semibold text-[#065F46]">
                    <Trophy className="w-4 h-4 text-[#059669] shrink-0" />
                    <span>Chúc mừng con đã hoàn thành cả 12 bài!</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetAllProgress}
                    className="text-[12.5px] font-semibold text-[#047857] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Học lại
                  </button>
                </div>
              )}
            </div>

            {/* Stage Puzzle Selector */}
            <div className="bg-white rounded-2xl border border-[#DBEAFE] p-5 space-y-3 shadow-sm">
              <div>
                <h2 className="text-[16px] font-bold text-[#0F172A]">{activeStageMeta.label}</h2>
                <p className="text-[13px] text-[#475569] mt-0.5 leading-relaxed">
                  {activeStageMeta.description}
                </p>
              </div>

              <div className="divide-y divide-[#EFF6FF]">
                {stagePuzzles.map((item) => {
                  const isCurrent = item.id === puzzle.id;
                  const done = progress.solvedIds.includes(item.id);
                  const earned = progress.starsById[item.id] ?? 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectPuzzleById(item.id)}
                      className={`w-full py-3 px-3 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer min-h-[48px] ${
                        isCurrent
                          ? 'bg-[#EFF6FF] text-[#0C4A6E]'
                          : 'hover:bg-[#F8FAFC] text-[#1E293B]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg text-[13px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                            done
                              ? 'bg-[#D1FAE5] text-[#047857]'
                              : isCurrent
                              ? 'bg-[#0284C7] text-white'
                              : 'bg-[#F1F5F9] text-[#475569]'
                          }`}
                        >
                          {done ? <CheckCircle2 className="w-4 h-4" /> : item.order}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold truncate">{item.title}</p>
                          <p className="text-[12px] text-[#64748B] truncate">
                            {item.difficultyLabel} · {item.alexGoalShort}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0" aria-label={`${earned || item.stars} sao`}>
                        {Array.from({ length: item.stars }).map((_, sIdx) => (
                          <Star
                            key={sIdx}
                            className={`w-3.5 h-3.5 ${
                              sIdx < earned
                                ? 'fill-[#F59E0B] text-[#F59E0B]'
                                : 'text-[#CBD5E1]'
                            }`}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
          </div>
        </div>
        )}
      </main>
    </div>
  );
};
