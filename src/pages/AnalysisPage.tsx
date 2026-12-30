import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square as StopIcon,
  Upload,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { sharedStockfish } from '../engine/stockfishEngine';
import { saveAnalysisToFirestore } from '../services/database';
import { getLocalAnalysis, saveLocalAnalysis } from '../services/localStore';
import { apiUrl } from '../services/trungService';
import type {
  AnalyzedMove,
  EngineScore,
  GameAnalysisSummary,
  PieceColor,
} from '../types/chess';
import {
  ACCURACY_FORMULA_NOTE_VI,
  CLASSIFICATION_META,
  CLASSIFICATION_ORDER,
} from '../utils/constants';
import {
  classifyMove,
  computeAverageAccuracy,
  createEmptyClassificationCounts,
  findNextPlyByClassification,
  formatScore,
  getMaterialBalance,
  scoreToEvalBarPercent,
} from '../utils/analysis';
import { parsePgnToMoves, uciLineToSan, uciToSan, validateFen } from '../utils/chessRules';
import { findDeepestOpening, lookupOpening } from '../utils/openings';
import { generateRuleBasedVietnameseExplanation } from '../utils/coach';
import { classifyMoveSoundKind, playChessSound, preloadChessSounds } from '../utils/sound';
import { Chessboard, type BoardArrow } from '../components/Chessboard';
import { MoveBadge } from '../components/MoveBadge';

function scoreToGraphValue(s: EngineScore): number {
  if (s.type === 'mate') return s.value > 0 ? 10 : -10;
  return Math.max(-10, Math.min(10, Number((s.value / 100).toFixed(2))));
}

export const AnalysisPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const gameIdParam = searchParams.get('gameId');
  const autoAnalyzeParam = searchParams.get('autoAnalyze') === '1';
  const navState = (location.state as { pgn?: string; gameId?: string } | null) ?? null;
  const { firebaseUser, games, settings, showToast } = useApp();

  const sourceGame = useMemo(
    () => (gameIdParam ? games.find((g) => g.id === gameIdParam) ?? null : null),
    [gameIdParam, games],
  );
  const initialPgnFromSource = sourceGame?.pgn || (navState?.pgn ?? '');

  const [pgnInput, setPgnInput] = useState('');
  const [fenInput, setFenInput] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const [currentFen, setCurrentFen] = useState('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [selectedPly, setSelectedPly] = useState(0);
  const [fens, setFens] = useState<string[]>(['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1']);
  const [sanMoves, setSanMoves] = useState<string[]>([]);
  const [analysis, setAnalysis] = useState<GameAnalysisSummary | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [analysisDepth, setAnalysisDepth] = useState(11);
  const [autoPlay, setAutoPlay] = useState(false);
  const [aiCoachLoading, setAiCoachLoading] = useState(false);
  const [aiCoachOverrides, setAiCoachOverrides] = useState<Record<number, { text: string; source: 'gemini' | 'rule' }>>({});
  const cancelFlagRef = useRef(false);
  const autoAnalyzedKeyRef = useRef<string | null>(null);
  const lastSoundPlyRef = useRef<{ fensLen: number; ply: number }>({ fensLen: 1, ply: 0 });

  const loadGameFromPgn = useCallback((pgn: string, gameId?: string) => {
    const parsed = parsePgnToMoves(pgn);
    if (!parsed.valid) {
      setImportError(parsed.error ?? 'PGN không hợp lệ.');
      return false;
    }
    const chess = new Chess(parsed.initialFen);
    const fenList = [chess.fen()];
    for (const san of parsed.sanMoves) {
      chess.move(san);
      fenList.push(chess.fen());
    }
    setFens(fenList);
    setSanMoves(parsed.sanMoves);
    setSelectedPly(fenList.length - 1);
    setCurrentFen(fenList[fenList.length - 1]);
    setImportError(null);
    setAiCoachOverrides({});

    if (gameId) {
      const cached = getLocalAnalysis(gameId);
      if (cached) setAnalysis(cached);
      else setAnalysis(null);
    } else {
      setAnalysis(null);
    }
    return true;
  }, []);

  // Load game from query param or route state automatically
  useEffect(() => {
    if (initialPgnFromSource) {
      setPgnInput(initialPgnFromSource);
      loadGameFromPgn(initialPgnFromSource, sourceGame?.id ?? navState?.gameId ?? gameIdParam ?? undefined);
    }
  }, [initialPgnFromSource, sourceGame?.id, navState?.gameId, gameIdParam, loadGameFromPgn]);

  // Auto-play timer
  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setSelectedPly((p) => {
        if (p >= fens.length - 1) {
          setAutoPlay(false);
          return p;
        }
        return p + 1;
      });
    }, 900);
    return () => window.clearInterval(id);
  }, [autoPlay, fens.length]);

  useEffect(() => {
    if (settings.soundEnabled) {
      void preloadChessSounds();
    }
  }, [settings.soundEnabled]);

  useEffect(() => {
    if (fens[selectedPly]) setCurrentFen(fens[selectedPly]);
    const prev = lastSoundPlyRef.current;
    lastSoundPlyRef.current = { fensLen: fens.length, ply: selectedPly };
    // Only play sound on explicit move step changes, never on initial PGN/FEN load
    if (prev.fensLen !== fens.length) return;
    if (selectedPly === prev.ply || selectedPly <= 0) return;
    const san = sanMoves[selectedPly - 1];
    if (san) {
      playChessSound(classifyMoveSoundKind({ san }), settings.soundEnabled);
    }
  }, [selectedPly, fens, sanMoves, settings.soundEnabled]);

  // Keyboard arrow navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') setSelectedPly((p) => Math.max(0, p - 1));
      if (e.key === 'ArrowRight') setSelectedPly((p) => Math.min(fens.length - 1, p + 1));
      if (e.key === 'Home') setSelectedPly(0);
      if (e.key === 'End') setSelectedPly(fens.length - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fens.length]);

  useEffect(() => {
    return () => {
      cancelFlagRef.current = true;
      sharedStockfish.stop();
    };
  }, []);

  const handleRunFullAnalysis = useCallback(async (overridePgn?: string) => {
    const pgnToAnalyze = overridePgn || initialPgnFromSource || pgnInput;
    const parsed = parsePgnToMoves(pgnToAnalyze);
    if (!parsed.valid) {
      setShowImport(true);
      setImportError(parsed.error ?? 'Vui lòng nhập PGN hợp lệ trước khi phân tích.');
      return;
    }

    cancelFlagRef.current = false;
    setAnalyzing(true);
    setProgress({ done: 0, total: parsed.uciMoves.length });

    try {
      await sharedStockfish.init();
      const chess = new Chess(parsed.initialFen);
      const analyzedMoves: AnalyzedMove[] = [];
      const whiteCounts = createEmptyClassificationCounts();
      const blackCounts = createEmptyClassificationCounts();
      const whiteLosses: number[] = [];
      const blackLosses: number[] = [];
      const whiteCpLosses: number[] = [];
      const blackCpLosses: number[] = [];

      const uciSoFar: string[] = [];
      const fenList = [chess.fen()];

      // Evaluate starting position once
      let prevSearch = await sharedStockfish.searchPosition({
        fen: chess.fen(),
        sideToMove: chess.turn(),
        depth: analysisDepth,
        moveTimeMs: 450,
        multiPv: 2,
      });

      for (let i = 0; i < parsed.uciMoves.length; i++) {
        if (cancelFlagRef.current) {
          showToast('Đã hủy phân tích ván đấu.', 'info');
          break;
        }

        const fenBefore = chess.fen();
        const mover = chess.turn();
        const uci = parsed.uciMoves[i];
        const moveObj = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (!moveObj) break;

        const fenAfter = chess.fen();
        fenList.push(fenAfter);
        uciSoFar.push(uci);

        const afterSearch = chess.isCheckmate()
          ? {
              bestMove: '',
              score: { type: 'mate' as const, value: mover === 'w' ? 0 : 0 },
              depth: analysisDepth,
              pv: [],
              candidates: [],
              engineName: sharedStockfish.getEngineName(),
            }
          : await sharedStockfish.searchPosition({
              fen: fenAfter,
              sideToMove: chess.turn(),
              depth: analysisDepth,
              moveTimeMs: 450,
              multiPv: 2,
            });

        // If mover just checkmated opponent, assign definitive winning mate score
        const evalAfterNormalized: EngineScore = chess.isCheckmate()
          ? { type: 'mate', value: mover === 'w' ? 1 : -1 }
          : afterSearch.score;

        const bookEntry = lookupOpening(uciSoFar);
        const secondGap =
          prevSearch.candidates.length >= 2 &&
          prevSearch.candidates[0].score.type === 'cp' &&
          prevSearch.candidates[1].score.type === 'cp'
            ? Math.abs(prevSearch.candidates[0].score.value - prevSearch.candidates[1].score.value)
            : 0;

        const cls = classifyMove({
          playedUci: uci,
          bestMoveUci: prevSearch.bestMove,
          evalBeforeWhite: prevSearch.score,
          evalAfterWhite: evalAfterNormalized,
          mover,
          isBook: Boolean(bookEntry),
          fenBefore,
          secondBestCpGap: secondGap,
        });

        const bestMoveSan = prevSearch.bestMove ? uciToSan(fenBefore, prevSearch.bestMove) : moveObj.san;
        const moveNumber = Math.floor(i / 2) + 1;
        const explanationVi = generateRuleBasedVietnameseExplanation({
          moveNumber,
          color: mover,
          san: moveObj.san,
          uci,
          bestMoveSan,
          bestMoveUci: prevSearch.bestMove || uci,
          fenBefore,
          fenAfter,
          evalBefore: prevSearch.score,
          evalAfter: evalAfterNormalized,
          cpLoss: cls.cpLoss,
          classification: cls.classification,
          openingName: bookEntry?.name,
        });

        const matBefore = getMaterialBalance(fenBefore).delta;
        const matAfter = getMaterialBalance(fenAfter).delta;

        analyzedMoves.push({
          ply: i + 1,
          moveNumber,
          color: mover,
          san: moveObj.san,
          uci,
          from: moveObj.from,
          to: moveObj.to,
          fenBefore,
          fenAfter,
          evalBefore: prevSearch.score,
          evalAfter: evalAfterNormalized,
          bestMoveUci: prevSearch.bestMove || uci,
          bestMoveSan,
          pv: prevSearch.pv,
          cpLoss: cls.cpLoss,
          winProbBefore: cls.winProbBefore,
          winProbAfter: cls.winProbAfter,
          winProbLoss: cls.winProbLoss,
          classification: cls.classification,
          openingName: bookEntry?.name,
          openingEco: bookEntry?.eco,
          materialDelta: matAfter - matBefore,
          explanationVi,
          coachSource: 'rule',
        });

        if (mover === 'w') {
          whiteCounts[cls.classification]++;
          whiteLosses.push(cls.winProbLoss);
          whiteCpLosses.push(cls.cpLoss);
        } else {
          blackCounts[cls.classification]++;
          blackLosses.push(cls.winProbLoss);
          blackCpLosses.push(cls.cpLoss);
        }

        prevSearch = afterSearch;
        setProgress({ done: i + 1, total: parsed.uciMoves.length });
      }

      if (analyzedMoves.length === 0) return;

      const avg = (arr: number[]) =>
        arr.length === 0 ? 0 : Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);

      const summary: GameAnalysisSummary = {
        gameId: sourceGame?.id,
        pgn: pgnToAnalyze,
        whiteAccuracy: computeAverageAccuracy(whiteLosses),
        blackAccuracy: computeAverageAccuracy(blackLosses),
        whiteAcpl: avg(whiteCpLosses),
        blackAcpl: avg(blackCpLosses),
        whiteCounts,
        blackCounts,
        moves: analyzedMoves,
        opening: findDeepestOpening(uciSoFar) ?? undefined,
        engineName: sharedStockfish.getEngineName(),
        depthUsed: analysisDepth,
        analyzedAt: Date.now(),
        accuracyFormulaNote: ACCURACY_FORMULA_NOTE_VI,
      };

      setFens(fenList);
      setSanMoves(parsed.sanMoves);
      setAnalysis(summary);
      saveLocalAnalysis(summary);
      if (firebaseUser) {
        saveAnalysisToFirestore(firebaseUser.uid, summary).catch(() => {});
      }
      showToast('Phân tích ván đấu hoàn tất!', 'success');
    } catch (err) {
      if (!(err instanceof Error && err.message === 'SEARCH_CANCELLED')) {
        showToast('Đã xảy ra lỗi khi phân tích ván đấu.', 'error');
      }
    } finally {
      setAnalyzing(false);
    }
  }, [analysisDepth, firebaseUser, initialPgnFromSource, pgnInput, showToast, sourceGame?.id]);

  // Auto-run analysis once when arriving directly from a finished game modal
  useEffect(() => {
    if (!autoAnalyzeParam || analyzing || !initialPgnFromSource) return;
    const targetId = sourceGame?.id ?? navState?.gameId ?? gameIdParam ?? initialPgnFromSource.slice(0, 32);
    if (autoAnalyzedKeyRef.current === targetId) return;
    if (gameIdParam && getLocalAnalysis(gameIdParam)) {
      autoAnalyzedKeyRef.current = targetId;
      return;
    }
    autoAnalyzedKeyRef.current = targetId;
    void handleRunFullAnalysis(initialPgnFromSource);
  }, [autoAnalyzeParam, analyzing, initialPgnFromSource, sourceGame?.id, navState?.gameId, gameIdParam, handleRunFullAnalysis]);

  const handleJumpToClassification = (classification: (typeof CLASSIFICATION_ORDER)[number], color?: PieceColor) => {
    if (!analysis) return;
    const nextPly = findNextPlyByClassification(analysis.moves, classification, selectedPly, color);
    if (nextPly !== null) setSelectedPly(nextPly);
  };

  const activeMove: AnalyzedMove | null =
    analysis && selectedPly > 0 ? analysis.moves[selectedPly - 1] ?? null : null;

  const evalBarScore: EngineScore = activeMove
    ? activeMove.evalAfter
    : analysis?.moves[0]?.evalBefore ?? { type: 'cp', value: 0 };
  const evalPercent = scoreToEvalBarPercent(evalBarScore);

  const arrows: BoardArrow[] = useMemo(() => {
    if (!activeMove) return [];
    const list: BoardArrow[] = [];
    if (activeMove.bestMoveUci && activeMove.bestMoveUci.length >= 4 && activeMove.bestMoveUci !== activeMove.uci) {
      list.push({
        from: activeMove.bestMoveUci.slice(0, 2),
        to: activeMove.bestMoveUci.slice(2, 4),
        color: '#168BFF',
      });
    }
    if (activeMove.classification === 'blunder' || activeMove.classification === 'mistake' || activeMove.classification === 'missed_win') {
      list.push({ from: activeMove.from, to: activeMove.to, color: '#EF4444' });
    }
    return list;
  }, [activeMove]);

  const evalGraphData = useMemo(() => {
    if (!analysis) return [];
    return [
      { ply: 0, label: 'Start', score: scoreToGraphValue(analysis.moves[0]?.evalBefore ?? { type: 'cp', value: 0 }) },
      ...analysis.moves.map((m) => ({
        ply: m.ply,
        label: `${m.moveNumber}${m.color === 'w' ? '.' : '...'} ${m.san}`,
        score: scoreToGraphValue(m.evalAfter),
      })),
    ];
  }, [analysis]);

  const askGeminiCoach = async () => {
    if (!activeMove) return;
    setAiCoachLoading(true);
    try {
      const res = await fetch(apiUrl('/api/coach'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moveNumber: activeMove.moveNumber,
          color: activeMove.color,
          san: activeMove.san,
          uci: activeMove.uci,
          bestMoveSan: activeMove.bestMoveSan,
          bestMoveUci: activeMove.bestMoveUci,
          fenBefore: activeMove.fenBefore,
          fenAfter: activeMove.fenAfter,
          evalBefore: activeMove.evalBefore,
          evalAfter: activeMove.evalAfter,
          cpLoss: activeMove.cpLoss,
          classification: activeMove.classification,
          openingName: activeMove.openingName,
        }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.toLowerCase().includes('application/json')) {
        throw new Error('STATIC_HOST');
      }
      const data = await res.json();
      if (data.explanation) {
        setAiCoachOverrides((prev) => ({
          ...prev,
          [activeMove.ply]: { text: data.explanation, source: data.source ?? 'rule' },
        }));
      }
    } catch {
      const localText = generateRuleBasedVietnameseExplanation({
        moveNumber: activeMove.moveNumber,
        color: activeMove.color,
        san: activeMove.san,
        uci: activeMove.uci,
        bestMoveSan: activeMove.bestMoveSan,
        bestMoveUci: activeMove.bestMoveUci,
        fenBefore: activeMove.fenBefore,
        fenAfter: activeMove.fenAfter,
        evalBefore: activeMove.evalBefore,
        evalAfter: activeMove.evalAfter,
        cpLoss: activeMove.cpLoss,
        classification: activeMove.classification,
        openingName: activeMove.openingName,
      });
      setAiCoachOverrides((prev) => ({
        ...prev,
        [activeMove.ply]: { text: localText, source: 'rule' },
      }));
    } finally {
      setAiCoachLoading(false);
    }
  };

  const activeCoachText = activeMove
    ? aiCoachOverrides[activeMove.ply]?.text ?? activeMove.explanationVi
    : 'Chọn một nước đi sau khi phân tích để xem nhận xét chi tiết từ ChessHard AI Coach.';

  const activePvSan = useMemo(() => {
    if (!activeMove || !activeMove.pv.length) return [];
    return uciLineToSan(activeMove.fenBefore, activeMove.pv, 6);
  }, [activeMove]);

  const handleLoadFen = () => {
    const check = validateFen(fenInput);
    if (!check.valid) {
      setImportError(check.error ?? 'FEN không hợp lệ.');
      return;
    }
    setFens([fenInput.trim()]);
    setSanMoves([]);
    setSelectedPly(0);
    setCurrentFen(fenInput.trim());
    setAnalysis(null);
    setImportError(null);
    setShowImport(false);
  };

  const handleBoardFreeMove = ({ from, to, promotion }: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' | 'p' | 'k' }) => {
    try {
      const c = new Chess(currentFen);
      const m = c.move({ from, to, promotion });
      if (!m) return false;
      setCurrentFen(c.fen());
      playChessSound(
        classifyMoveSoundKind({
          inCheck: c.inCheck(),
          flags: m.flags,
          captured: m.captured,
          san: m.san,
        }),
        settings.soundEnabled,
      );
      return true;
    } catch {
      return false;
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-[0.24em] text-[#6E7786]">
            Phòng phân tích · Stockfish 19
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F2F0EC] leading-[1.08]">
            Phân tích ván đấu
          </h1>
          <p className="text-[13.5px] text-[#848E9E]">
            {sourceGame
              ? `${sourceGame.whiteName} đối đầu ${sourceGame.blackName} · ${sourceGame.timeControlLabel}`
              : 'Nhập PGN/FEN hoặc chọn một biên bản từ Lịch sử để thẩm định từng nước đi với Stockfish 19.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="ch-btn-ghost rounded-[6px] px-4 py-2.5 text-[13px] font-medium flex items-center gap-2 min-h-[44px]"
          >
            <Upload className="w-4 h-4 text-[#6BB0FF]" />
            Nhập PGN / FEN
          </button>

          {analyzing ? (
            <button
              type="button"
              onClick={() => {
                cancelFlagRef.current = true;
                sharedStockfish.stop();
              }}
              className="rounded-[6px] px-4 py-2.5 text-[13px] font-medium bg-[#B84A4A] text-[#F2F0EC] flex items-center gap-2 min-h-[44px]"
            >
              <StopIcon className="w-3.5 h-3.5" />
              Hủy ({progress.done}/{progress.total})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleRunFullAnalysis()}
              className="ch-btn-primary rounded-[6px] px-5 py-2.5 text-[13px] font-semibold min-h-[44px]"
            >
              Phân tích Stockfish
            </button>
          )}
        </div>
      </header>

      {/* Analysis progress bar */}
      {analyzing && (
        <div className="ch-card p-4 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-[#168BFF]">Đang phân tích ván đấu...</span>
            <span className="font-mono-num text-[#F8FAFC]">
              Đã phân tích {progress.done}/{progress.total} nước đi
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#0B1120] overflow-hidden">
            <div
              className="h-full bg-[#168BFF] transition-all duration-200"
              style={{ width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 5}%` }}
            />
          </div>
        </div>
      )}

      {/* Import Drawer */}
      {showImport && (
        <div className="ch-card p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="pgn-import" className="text-sm font-semibold text-[#F8FAFC]">Dán PGN</label>
              <textarea
                id="pgn-import"
                rows={4}
                value={pgnInput}
                onChange={(e) => setPgnInput(e.target.value)}
                placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6..."
                className="w-full rounded-xl bg-[#0B1120] border border-[#1E293B] p-3 text-sm text-[#F8FAFC] font-mono-num"
              />
              <button
                type="button"
                onClick={() => {
                  if (loadGameFromPgn(pgnInput)) setShowImport(false);
                }}
                className="ch-btn-primary rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px]"
              >
                Tải PGN
              </button>
            </div>
            <div className="space-y-2">
              <label htmlFor="fen-import" className="text-sm font-semibold text-[#F8FAFC]">Dán FEN</label>
              <input
                id="fen-import"
                type="text"
                value={fenInput}
                onChange={(e) => setFenInput(e.target.value)}
                placeholder="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
                className="w-full rounded-xl bg-[#0B1120] border border-[#1E293B] p-3 text-sm text-[#F8FAFC] font-mono-num"
              />
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleLoadFen}
                  className="ch-btn-primary rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px]"
                >
                  Tải FEN
                </button>
                <label className="text-xs text-[#94A3B8] flex items-center gap-2">
                  Độ sâu:
                  <select
                    value={analysisDepth}
                    onChange={(e) => setAnalysisDepth(Number(e.target.value))}
                    className="rounded-lg bg-[#0B1120] border border-[#1E293B] px-2 py-1 text-white"
                  >
                    <option value={8}>8 (Nhanh)</option>
                    <option value={11}>11 (Cân bằng)</option>
                    <option value={14}>14 (Sâu)</option>
                  </select>
                </label>
              </div>
            </div>
          </div>
          {importError && <p className="text-xs text-[#FCA5A5]">{importError}</p>}
        </div>
      )}

      {/* Main Analysis Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Eval Bar + Board */}
        <div className="lg:col-span-7 flex flex-col items-center gap-3">
          <div className="flex items-stretch gap-2.5 w-full max-w-[630px] ch-board-fit-analysis">
            {/* Vertical Eval Bar */}
            <div
              className="relative w-7 rounded-xl overflow-hidden border border-[#1E293B] bg-[#0F172A] shrink-0 flex flex-col justify-between items-center py-1.5"
              aria-label={`Đánh giá thế cờ ${formatScore(evalBarScore)}`}
            >
              <div
                className="w-full absolute bottom-0 inset-x-0 bg-[#F8FAFC] transition-all duration-300"
                style={{ height: `${Math.max(4, Math.min(96, evalPercent))}%` }}
              />
              <span className="relative z-10 text-[9px] font-bold font-mono-num text-[#94A3B8]">
                {evalBarScore.value < 0 ? formatScore(evalBarScore) : ''}
              </span>
              <span className="relative z-10 text-[9px] font-bold font-mono-num text-[#0F172A]">
                {evalBarScore.value >= 0 ? formatScore(evalBarScore) : ''}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <Chessboard
                fen={currentFen}
                orientation={orientation}
                interactive={!analyzing}
                lastMove={activeMove ? { from: activeMove.from, to: activeMove.to } : null}
                arrows={arrows}
                moveBadge={
                  activeMove
                    ? { square: activeMove.to, classification: activeMove.classification }
                    : null
                }
                boardTheme={settings.boardTheme}
                pieceStyle={settings.pieceStyle}
                showCoordinates={settings.showCoordinates}
                showLegalMoves={settings.showLegalMoves}
                highlightLastMove={settings.highlightLastMove}
                animationSpeed={settings.animationSpeed}
                onMove={handleBoardFreeMove}
                sizeClassName="w-full"
              />
            </div>
          </div>

          {/* Replay controls */}
          <div className="flex items-center justify-center gap-1.5 w-full max-w-[630px] ch-board-fit-analysis pt-1">
            <button
              type="button"
              onClick={() => setSelectedPly(0)}
              aria-label="Nước đầu tiên"
              className="ch-btn-ghost p-2.5 rounded-[6px] text-[#929AA8] min-h-[42px] min-w-[42px] flex items-center justify-center"
            >
              <ChevronFirst className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedPly((p) => Math.max(0, p - 1))}
              aria-label="Nước trước"
              className="ch-btn-ghost p-2.5 rounded-[6px] text-[#929AA8] min-h-[42px] min-w-[42px] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              aria-label={autoPlay ? 'Tạm dừng' : 'Tự động phát'}
              className="ch-btn-primary p-2.5 rounded-[6px] min-h-[42px] min-w-[52px] flex items-center justify-center"
            >
              {autoPlay ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSelectedPly((p) => Math.min(fens.length - 1, p + 1))}
              aria-label="Nước kế tiếp"
              className="ch-btn-ghost p-2.5 rounded-[6px] text-[#929AA8] min-h-[42px] min-w-[42px] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedPly(fens.length - 1)}
              aria-label="Nước cuối cùng"
              className="ch-btn-ghost p-2.5 rounded-[6px] text-[#929AA8] min-h-[42px] min-w-[42px] flex items-center justify-center"
            >
              <ChevronLast className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              aria-label="Xoay bàn cờ"
              className="ch-btn-ghost p-2.5 rounded-[6px] text-[#929AA8] min-h-[42px] min-w-[42px] flex items-center justify-center"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right: Summary + Vietnamese AI Coach + Move list */}
        <div className="lg:col-span-5 space-y-4">
          {/* Accuracy Summary & 10 Move Evaluation Badges */}
          {analysis ? (
            <div className="ch-card p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>{analysis.engineName} · Độ sâu {analysis.depthUsed}</span>
                {analysis.opening && (
                  <span className="text-[#CCA476] truncate max-w-[55%]">
                    {analysis.opening.eco} {analysis.opening.name}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-[#0B1120] border border-[#1E293B] p-2.5 text-center">
                  <p className="text-[11px] text-[#94A3B8]">Độ chính xác Trắng*</p>
                  <p className="text-xl font-bold text-[#F8FAFC] font-mono-num">{analysis.whiteAccuracy}%</p>
                  <p className="text-[11px] text-[#64748B] tabular-nums">ACPL {analysis.whiteAcpl}</p>
                </div>
                <div className="rounded-lg bg-[#0B1120] border border-[#1E293B] p-2.5 text-center">
                  <p className="text-[11px] text-[#94A3B8]">Độ chính xác Đen*</p>
                  <p className="text-xl font-bold text-[#F8FAFC] font-mono-num">{analysis.blackAccuracy}%</p>
                  <p className="text-[11px] text-[#64748B] tabular-nums">ACPL {analysis.blackAcpl}</p>
                </div>
              </div>

              <div className="border-t border-white/[0.07] pt-2.5 space-y-1">
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 px-1 pb-1 text-[10.5px] font-medium text-[#6E7786]">
                  <span>Đánh giá nước đi (10 loại)</span>
                  <span className="w-8 text-center">Trắng</span>
                  <span className="w-8 text-center">Đen</span>
                </div>
                <div className="space-y-0.5" data-testid="classification-breakdown">
                  {CLASSIFICATION_ORDER.map((k) => {
                    const meta = CLASSIFICATION_META[k];
                    const wCount = analysis.whiteCounts[k];
                    const bCount = analysis.blackCounts[k];
                    const hasAny = wCount > 0 || bCount > 0;
                    const isActive = activeMove?.classification === k;
                    return (
                      <div
                        key={k}
                        className={`grid grid-cols-[1fr_auto_auto] items-center gap-x-4 px-1.5 py-1 rounded-md transition-colors ${
                          isActive
                            ? 'bg-white/[0.06]'
                            : hasAny
                            ? 'hover:bg-white/[0.04]'
                            : 'opacity-45'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={!hasAny}
                          onClick={() => handleJumpToClassification(k)}
                          className="flex items-center gap-2 text-left min-w-0 disabled:cursor-default"
                        >
                          <MoveBadge classification={k} size={20} showTitle={false} decorative />
                          <span className="text-[12.5px] font-medium truncate" style={{ color: meta.color }}>
                            {meta.labelVi}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={wCount === 0}
                          onClick={() => handleJumpToClassification(k, 'w')}
                          aria-label={`${meta.labelVi} Trắng: ${wCount}`}
                          className="w-8 text-center font-mono-num text-[12.5px] font-semibold tabular-nums text-[#F2F0EC] hover:text-[#6BB0FF] disabled:text-[#626B7A] disabled:cursor-default"
                        >
                          {wCount}
                        </button>
                        <button
                          type="button"
                          disabled={bCount === 0}
                          onClick={() => handleJumpToClassification(k, 'b')}
                          aria-label={`${meta.labelVi} Đen: ${bCount}`}
                          className="w-8 text-center font-mono-num text-[12.5px] font-semibold tabular-nums text-[#CBD5E1] hover:text-[#6BB0FF] disabled:text-[#626B7A] disabled:cursor-default"
                        >
                          {bCount}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              <p className="text-[10.5px] text-[#64748B] leading-snug">*{analysis.accuracyFormulaNote}</p>
            </div>
          ) : (
            <div className="ch-card p-4 space-y-2.5" data-testid="classification-legend">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-[#F2F0EC]">10 biểu tượng đánh giá nước đi</h2>
                <span className="text-[11px] text-[#7D8696]">Tự chấm sau phân tích</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {CLASSIFICATION_ORDER.map((k) => {
                  const meta = CLASSIFICATION_META[k];
                  return (
                    <div key={k} className="flex items-center gap-2 min-w-0">
                      <MoveBadge classification={k} size={20} showTitle={false} decorative />
                      <span className="text-[12px] truncate" style={{ color: meta.color }}>
                        {meta.labelVi}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Vietnamese AI Coach */}
          <div className="bg-[#0A0E16] border border-white/[0.08] rounded-[8px] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
              <h2 className="font-display text-xl font-semibold text-[#F2F0EC] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#CBB47E]" strokeWidth={1.6} />
                ChessHard AI Coach
              </h2>
              {activeMove && (
                <button
                  type="button"
                  onClick={askGeminiCoach}
                  disabled={aiCoachLoading}
                  className="text-[12px] font-medium text-[#6BB0FF] hover:text-[#98C8FF] disabled:opacity-50"
                >
                  {aiCoachLoading ? 'Đang giải thích…' : 'Giải thích sâu hơn'}
                </button>
              )}
            </div>

            {activeMove && (
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="flex items-center gap-2 font-mono-num font-medium text-[#F2F0EC]">
                  <MoveBadge classification={activeMove.classification} size={22} showTitle={false} decorative />
                  <span>
                    {activeMove.moveNumber}{activeMove.color === 'w' ? '.' : '...'} {activeMove.san}
                  </span>
                </span>
                <span style={{ color: CLASSIFICATION_META[activeMove.classification].color }} className="font-medium text-[12.5px] whitespace-nowrap">
                  {CLASSIFICATION_META[activeMove.classification].labelVi} ({formatScore(activeMove.evalAfter)})
                </span>
              </div>
            )}

            <p className="text-[13.5px] text-[#C2C8D2] leading-[1.68]">{activeCoachText}</p>

            {activeMove && activeMove.bestMoveUci !== activeMove.uci && (
              <p className="text-[12.5px] text-[#7D8696]">
                Nước tối ưu:{' '}
                <span className="text-[#6BB0FF] font-medium font-mono-num">{activeMove.bestMoveSan}</span>
                {activePvSan.length > 0 && ` · Biến chính: ${activePvSan.join(' ')}`}
              </p>
            )}
          </div>

          {/* Clickable Move List */}
          <div className="ch-card p-4">
            <h2 className="text-sm font-bold text-[#F8FAFC] mb-2">Danh sách nước đi</h2>
            <div className="h-56 overflow-y-auto ch-scroll grid grid-cols-2 gap-1 font-mono-num text-sm">
              {sanMoves.length === 0 ? (
                <p className="col-span-2 text-xs text-[#94A3B8] py-8 text-center">
                  Nhấn &ldquo;Nhập PGN / FEN&rdquo; hoặc mở một ván từ Lịch sử đấu.
                </p>
              ) : (
                sanMoves.map((san, idx) => {
                  const ply = idx + 1;
                  const analyzed = analysis?.moves[idx];
                  const active = selectedPly === ply;
                  return (
                    <button
                      key={ply}
                      type="button"
                      onClick={() => setSelectedPly(ply)}
                      className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                        active
                          ? 'bg-[#0066FF]/25 border border-[#168BFF] text-white'
                          : 'bg-[#0B1120] border border-transparent hover:border-[#1E293B] text-[#CBD5E1]'
                      }`}
                    >
                      <span className="truncate">
                        <span className="text-[#64748B] mr-1.5">
                          {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.` : ''}
                        </span>
                        {san}
                      </span>
                      {analyzed && (
                        <MoveBadge classification={analyzed.classification} size={18} />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Evaluation Graph */}
      {evalGraphData.length > 1 && (
        <section className="ch-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#F8FAFC]">Biểu đồ đánh giá thế cờ</h2>
            <p className="text-xs text-[#94A3B8]">Nhấp vào điểm bất kỳ để nhảy đến nước đi đó</p>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={evalGraphData}
                onClick={(state) => {
                  if (state && typeof state.activeTooltipIndex === 'number') {
                    setSelectedPly(state.activeTooltipIndex);
                  }
                }}
              >
                <defs>
                  <linearGradient id="evalArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#168BFF" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#168BFF" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" hide />
                <YAxis domain={[-10, 10]} stroke="#475569" tick={{ fill: '#94A3B8', fontSize: 11 }} width={32} />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1120',
                    borderColor: '#1E293B',
                    borderRadius: 10,
                    color: '#F8FAFC',
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="score" stroke="#168BFF" strokeWidth={2} fill="url(#evalArea)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
};
