import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FlipVertical2,
  Lightbulb,
  Loader2,
  RotateCcw,
  Swords,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Chessboard } from '../components/Chessboard';
import {
  CoachTrungAvatar,
  VoiceControlButton,
  VoiceWaveform,
} from '../components/CoachTrungAvatar';
import { TrungChatPanel, type TrungChatMessage } from '../components/trung/TrungChatPanel';
import { useApp } from '../context/AppContext';
import {
  LESSON_STAGES,
  TRUNG_LESSONS,
  loadCompletedLessons,
  saveCompletedLessons,
  type LessonStageId,
  type TrungLesson,
} from '../data/trungLessons';
import { StockfishWorkerEngine, type SearchResult } from '../engine/stockfishEngine';
import { useTrungVoice } from '../hooks/useTrungVoice';
import {
  fetchTrungHealth,
  isKnownStaticHost,
  requestTrungChat,
  toBoardArrows,
  TrungApiError,
  uciToSanSafe,
  type MaleVoiceId,
  type TrungArrow,
  type TrungMode,
} from '../services/trungService';
import type { EngineScore, PieceColor, PieceType } from '../types/chess';
import { classifyMove, formatScore } from '../utils/analysis';
import { generateRuleBasedVietnameseExplanation } from '../utils/coach';
import { classifyMoveSoundKind, playChessSound, preloadChessSounds } from '../utils/sound';

const TRUNG_STRENGTHS = [
  { id: 'relaxed', label: 'Cơ bản (800)', skillLevel: 2, depth: 5, moveTimeMs: 320, limitStrength: true, uciElo: 800 },
  { id: 'club', label: 'Trung cấp (1350)', skillLevel: 7, depth: 8, moveTimeMs: 420, limitStrength: true, uciElo: 1350 },
  { id: 'strong', label: 'Khá (1800)', skillLevel: 12, depth: 10, moveTimeMs: 520, limitStrength: true, uciElo: 1800 },
  { id: 'master', label: 'Cao thủ (2200)', skillLevel: 16, depth: 12, moveTimeMs: 620, limitStrength: true, uciElo: 2200 },
] as const;

const VOICE_OPTIONS: Array<{ id: MaleVoiceId; label: string }> = [
  { id: 'Charon', label: 'Trầm ấm' },
  { id: 'Fenrir', label: 'Đĩnh đạc' },
  { id: 'Puck', label: 'Nhẹ nhàng' },
];

const RATE_OPTIONS = [0.9, 1.0, 1.15];

const PLAY_WELCOME =
  'Chào bạn, mình là Trung. Hôm nay hai anh em mình cùng luyện một ván nhẹ nhàng nhé! Cứ tự tin đi nước đầu tiên, mình sẽ đồng hành và góp ý bằng giọng nói.';

const PLAY_QUICK_PROMPTS = [
  'Nước này ổn không?',
  'Tôi nên đi đâu?',
  'Đối thủ đang dọa gì?',
];

const ANALYZE_QUICK_PROMPTS = [
  'Tại sao nước này yếu?',
  'Nước tốt nhất là gì?',
  'Kế hoạch tiếp theo?',
];

interface AnalysisNode {
  fen: string;
  san?: string;
  uci?: string;
  from?: string;
  to?: string;
  color?: PieceColor;
  moveNumber: number;
}

export const CoachTrungPage: React.FC = () => {
  const { firebaseUser, games, settings } = useApp();
  const voice = useTrungVoice();
  const engineRef = useRef<StockfishWorkerEngine | null>(null);
  const aiDelayTimerRef = useRef<number | null>(null);
  const isUnmountedRef = useRef(false);

  const [mode, setMode] = useState<TrungMode>('play');
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [activeArrows, setActiveArrows] = useState<TrungArrow[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [isCoachThinking, setIsCoachThinking] = useState(false);
  const [geminiChatUnavailable, setGeminiChatUnavailable] = useState(() => isKnownStaticHost());
  const geminiChatUnavailableRef = useRef(isKnownStaticHost());

  // --- Shared Play Mode State ---
  const [strengthId, setStrengthId] = useState<string>('club');
  const [playChess, setPlayChess] = useState(() => new Chess());
  const [playFen, setPlayFen] = useState(() => new Chess().fen());
  const [playLastMove, setPlayLastMove] = useState<{ from: string; to: string } | null>(null);
  const [playSanMoves, setPlaySanMoves] = useState<string[]>([]);
  const [playLastMoverIsAi, setPlayLastMoverIsAi] = useState(false);
  const [isAiMoving, setIsAiMoving] = useState(false);
  const [playEval, setPlayEval] = useState<EngineScore>({ type: 'cp', value: 0 });
  const [playBestMove, setPlayBestMove] = useState<{ san: string; uci: string; pv: string[] } | null>(null);
  const [playMessages, setPlayMessages] = useState<TrungChatMessage[]>([
    {
      id: 'play-welcome',
      role: 'coach',
      text: PLAY_WELCOME,
      source: 'lesson',
      timestamp: Date.now(),
    },
  ]);

  // --- Lesson Mode State ---
  const [completedLessons, setCompletedLessons] = useState<string[]>(() =>
    loadCompletedLessons(firebaseUser?.uid),
  );
  const [activeLessonId, setActiveLessonId] = useState<string>(TRUNG_LESSONS[0].id);
  const [lessonFen, setLessonFen] = useState(TRUNG_LESSONS[0].initialFen);
  const [lessonLastMove, setLessonLastMove] = useState<{ from: string; to: string } | null>(null);
  const [lessonCompletedCurrent, setLessonCompletedCurrent] = useState(false);
  const [lessonFeedback, setLessonFeedback] = useState<string>(TRUNG_LESSONS[0].introText);
  const [lessonFeedbackTone, setLessonFeedbackTone] = useState<'neutral' | 'success' | 'retry'>('neutral');
  const [lessonStageFilter, setLessonStageFilter] = useState<'all' | LessonStageId>('all');

  // --- Analyze Mode State ---
  const [analyzeNodes, setAnalyzeNodes] = useState<AnalysisNode[]>([
    { fen: new Chess().fen(), moveNumber: 0 },
  ]);
  const [analyzeIdx, setAnalyzeIdx] = useState(0);
  const [analyzeInput, setAnalyzeInput] = useState('');
  const [analyzeInputError, setAnalyzeInputError] = useState<string | null>(null);
  const [analyzeEval, setAnalyzeEval] = useState<EngineScore | null>(null);
  const [analyzeEvalBefore, setAnalyzeEvalBefore] = useState<EngineScore | null>(null);
  const [analyzeBestMove, setAnalyzeBestMove] = useState<{ san: string; uci: string; pv: string[] } | null>(null);
  const [analyzeDepth, setAnalyzeDepth] = useState(0);
  const [isAnalyzingPos, setIsAnalyzingPos] = useState(false);
  const [analyzeMessages, setAnalyzeMessages] = useState<TrungChatMessage[]>([
    {
      id: 'analyze-welcome',
      role: 'coach',
      text: 'Bạn có thể dán biên bản PGN, thế cờ FEN hoặc chọn một ván đã lưu bên dưới. Khi tua từng nước đi, anh sẽ nhờ Stockfish 19 kiểm tra và giải thích rõ ràng bằng giọng nói cho bạn.',
      source: 'lesson',
      timestamp: Date.now(),
    },
  ]);

  const activeLesson: TrungLesson = useMemo(
    () => TRUNG_LESSONS.find((l) => l.id === activeLessonId) ?? TRUNG_LESSONS[0],
    [activeLessonId],
  );
  const activeStep = activeLesson.steps[0];
  const currentAnalyzeNode = analyzeNodes[analyzeIdx] ?? analyzeNodes[0];

  const selectedStrength = useMemo(
    () => TRUNG_STRENGTHS.find((s) => s.id === strengthId) ?? TRUNG_STRENGTHS[1],
    [strengthId],
  );

  // Sync completed lessons when user account switches
  useEffect(() => {
    setCompletedLessons(loadCompletedLessons(firebaseUser?.uid));
  }, [firebaseUser?.uid]);

  useEffect(() => {
    if (settings.soundEnabled) {
      void preloadChessSounds();
    }
  }, [settings.soundEnabled]);

  const prevAnalyzeStepRef = useRef<{ nodesLen: number; idx: number }>({ nodesLen: 0, idx: 0 });
  useEffect(() => {
    const prev = prevAnalyzeStepRef.current;
    prevAnalyzeStepRef.current = { nodesLen: analyzeNodes.length, idx: analyzeIdx };
    if (mode !== 'analyze') return;
    if (prev.nodesLen !== analyzeNodes.length) return;
    if (analyzeIdx === prev.idx || analyzeIdx <= 0) return;
    const node = analyzeNodes[analyzeIdx];
    if (node?.san) {
      playChessSound(classifyMoveSoundKind({ san: node.san }), settings.soundEnabled);
    }
  }, [analyzeIdx, analyzeNodes, mode, settings.soundEnabled]);

  // Lifecycle for Stockfish worker, pending timers & initial Gemini health status
  useEffect(() => {
    isUnmountedRef.current = false;
    engineRef.current = new StockfishWorkerEngine();

    void fetchTrungHealth().then((health) => {
      if (isUnmountedRef.current) return;
      if (health.staticHost || health.geminiCreditsDepleted || !health.coachTrungAvailable) {
        geminiChatUnavailableRef.current = true;
        setGeminiChatUnavailable(true);
        voice.markGeminiUnavailable(
          health.geminiCreditsDepleted
            ? 'Tín dụng Gemini API đã hết (402). Đang dùng Stockfish 19 cục bộ.'
            : 'Đang chạy chế độ HLV Trung cục bộ (Stockfish 19).',
        );
      }
    });

    return () => {
      isUnmountedRef.current = true;
      if (aiDelayTimerRef.current) {
        window.clearTimeout(aiDelayTimerRef.current);
        aiDelayTimerRef.current = null;
      }
      engineRef.current?.terminate();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stop speech cleanly when switching tabs
  const handleSwitchMode = (next: TrungMode) => {
    if (next === mode) return;
    voice.stop();
    setChatError(null);
    setActiveArrows([]);
    setMode(next);
    if (next === 'lesson') {
      loadLesson(activeLesson, false);
    }
  };

  // Helper to run Stockfish search safely
  const evaluateFenWithStockfish = useCallback(
    async (
      fen: string,
      opts?: { depth?: number; moveTimeMs?: number; skillLevel?: number; limitStrength?: boolean; uciElo?: number },
    ): Promise<SearchResult | null> => {
      if (!engineRef.current) return null;
      const side = (fen.split(' ')[1] === 'b' ? 'b' : 'w') as PieceColor;
      try {
        return await engineRef.current.searchPosition({
          fen,
          sideToMove: side,
          depth: opts?.depth ?? 9,
          moveTimeMs: opts?.moveTimeMs ?? 480,
          skillLevel: opts?.skillLevel ?? 20,
          limitStrength: opts?.limitStrength ?? false,
          uciElo: opts?.uciElo,
        });
      } catch (err) {
        if (err instanceof Error && err.message === 'SEARCH_CANCELLED') return null;
        return null;
      }
    },
    [],
  );

  // Append coach message & speak if auto-read enabled
  const pushPlayCoachMessage = useCallback(
    (msg: Omit<TrungChatMessage, 'id' | 'role' | 'timestamp'>, shouldSpeak = true) => {
      const full: TrungChatMessage = {
        id: `coach-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'coach',
        timestamp: Date.now(),
        ...msg,
      };
      setPlayMessages((prev) => [...prev.slice(-24), full]);
      if (msg.arrows && msg.arrows.length > 0) {
        setActiveArrows(msg.arrows);
      }
      if (shouldSpeak && voice.autoSpeak) {
        void voice.speak(full.text);
      }
    },
    [voice],
  );

  const pushAnalyzeCoachMessage = useCallback(
    (msg: Omit<TrungChatMessage, 'id' | 'role' | 'timestamp'>, shouldSpeak = true) => {
      const full: TrungChatMessage = {
        id: `anl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'coach',
        timestamp: Date.now(),
        ...msg,
      };
      setAnalyzeMessages((prev) => [...prev.slice(-24), full]);
      if (msg.arrows && msg.arrows.length > 0) {
        setActiveArrows(msg.arrows);
      }
      if (shouldSpeak && voice.autoSpeak) {
        void voice.speak(full.text);
      }
    },
    [voice],
  );

  // Ask Trung (Gemini server route grounded with Stockfish)
  const askTrungAboutPosition = useCallback(
    async (params: {
      targetMode: TrungMode;
      fen: string;
      userMessage?: string;
      lastMove?: { san: string; uci: string; color: PieceColor; moveNumber: number };
      evalScore?: EngineScore;
      bestMove?: { san: string; uci: string };
      pv?: string[];
      cpLoss?: number;
      classification?: string;
      lessonContext?: { title: string; goal: string; stepInstruction: string };
      history: TrungChatMessage[];
      fallbackText?: string;
      fallbackArrows?: TrungArrow[];
    }) => {
      setChatError(null);

      // If Gemini chat is unavailable (static GitHub Pages host / 402 / missing key), answer warmly with Stockfish 19 right away.
      if (geminiChatUnavailableRef.current || voice.geminiUnavailable) {
        const evalStr = formatScore(params.evalScore ?? { type: 'cp', value: 0 });
        const q = (params.userMessage || '').toLowerCase();
        let localText = params.fallbackText;
        if (q.includes('ổn không') || q.includes('tốt không')) {
          localText = params.bestMove
            ? `Đánh giá thế cờ hiện tại là ${evalStr}. Bạn đang giữ thế khá ổn; nếu muốn tối ưu thêm, anh gợi ý cân nhắc nước ${params.bestMove.san} nhé.`
            : `Đánh giá hiện tại theo Stockfish 19 là ${evalStr}. Cứ bình tĩnh kiểm soát trung tâm và bảo vệ Vua an toàn nhé.`;
        } else if (q.includes('đi đâu') || q.includes('tốt nhất')) {
          localText = params.bestMove
            ? `Anh khuyên bạn xem xét nước ${params.bestMove.san} (mũi tên xanh lá trên bàn cờ). Stockfish 19 chấm thế cờ hiện tại khoảng ${evalStr}.`
            : `Thế cờ đang ở mức ${evalStr}. Bạn ưu tiên phát triển quân nhẹ và nhập thành sớm nhé.`;
        } else if (q.includes('dọa gì') || q.includes('nguy hiểm')) {
          localText = params.bestMove
            ? `Để phòng thủ chủ động ở thế cờ ${evalStr}, phương án chắc chắn nhất Stockfish gợi ý là ${params.bestMove.san}.`
            : `Hiện đánh giá là ${evalStr}. Bạn kiểm tra xem có quân nào chưa được bảo vệ trước khi tấn công nhé.`;
        } else if (q.includes('kế hoạch') || q.includes('tiếp theo')) {
          localText = params.bestMove
            ? `Kế hoạch hợp lý lúc này là hướng tới nước ${params.bestMove.san} (điểm thế cờ ${evalStr}), sau đó kết nối các quân nặng ở trung tâm.`
            : `Ở thế cờ ${evalStr}, bạn cứ giữ vững cấu trúc tốt, đưa Xe vào cột mở và phối hợp các quân nhẹ.`;
        } else if (!localText) {
          localText = params.bestMove
            ? `Theo Stockfish 19 cục bộ, đánh giá hiện tại là ${evalStr}. Nước đáng cân nhắc nhất là ${params.bestMove.san}.`
            : `Đánh giá thế cờ hiện tại từ Stockfish 19 cục bộ: ${evalStr}.`;
        }
        if (params.targetMode === 'analyze') {
          pushAnalyzeCoachMessage({ text: localText, source: 'stockfish_local', arrows: params.fallbackArrows }, true);
        } else {
          pushPlayCoachMessage({ text: localText, source: 'stockfish_local', arrows: params.fallbackArrows }, true);
        }
        return;
      }

      setIsCoachThinking(true);
      try {
        const res = await requestTrungChat({
          mode: params.targetMode,
          fen: params.fen,
          userMessage: params.userMessage,
          lastMove: params.lastMove,
          evalScore: params.evalScore,
          bestMove: params.bestMove,
          pv: params.pv,
          cpLoss: params.cpLoss,
          classification: params.classification,
          lessonContext: params.lessonContext,
          history: params.history.slice(-6).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        });
        if (isUnmountedRef.current) return;
        const arrows = res.arrows.length > 0 ? res.arrows : params.fallbackArrows ?? [];
        if (params.targetMode === 'analyze') {
          pushAnalyzeCoachMessage({ text: res.reply, source: 'gemini', arrows });
        } else {
          pushPlayCoachMessage({ text: res.reply, source: 'gemini', arrows });
        }
      } catch (err) {
        if (isUnmountedRef.current) return;
        const isFallbackCode =
          err instanceof TrungApiError &&
          (err.code === 'CREDITS_DEPLETED' ||
            err.code === 'AUTH_ERROR' ||
            err.code === 'STATIC_HOST');
        const msg = err instanceof Error ? err.message : 'Đang dùng Stockfish 19 cục bộ.';

        if (isFallbackCode) {
          geminiChatUnavailableRef.current = true;
          setGeminiChatUnavailable(true);
          voice.markGeminiUnavailable(msg);
          setChatError(null);
        }

        const localText =
          params.fallbackText ||
          (params.bestMove
            ? `Theo Stockfish 19 cục bộ, đánh giá hiện tại là ${formatScore(params.evalScore ?? { type: 'cp', value: 0 })}. Phương án mạnh nhất là ${params.bestMove.san}.`
            : undefined);

        if (localText) {
          setChatError(null);
          if (params.targetMode === 'analyze') {
            pushAnalyzeCoachMessage(
              { text: localText, source: 'stockfish_local', arrows: params.fallbackArrows },
              true,
            );
          } else {
            pushPlayCoachMessage(
              { text: localText, source: 'stockfish_local', arrows: params.fallbackArrows },
              true,
            );
          }
        } else if (!isFallbackCode) {
          setChatError(msg);
        }
      } finally {
        if (!isUnmountedRef.current) setIsCoachThinking(false);
      }
    },
    [pushAnalyzeCoachMessage, pushPlayCoachMessage, voice],
  );

  // ========================= PLAY MODE =========================
  const handleStartNewPlayGame = useCallback(() => {
    if (aiDelayTimerRef.current) {
      window.clearTimeout(aiDelayTimerRef.current);
      aiDelayTimerRef.current = null;
    }
    engineRef.current?.newGame();
    voice.stop();
    const fresh = new Chess();
    setPlayChess(fresh);
    setPlayFen(fresh.fen());
    setPlayLastMove(null);
    setPlaySanMoves([]);
    setPlayLastMoverIsAi(false);
    setIsAiMoving(false);
    setPlayEval({ type: 'cp', value: 0 });
    setPlayBestMove(null);
    setActiveArrows([]);
    setChatError(null);
    setPlayMessages([
      {
        id: `play-new-${Date.now()}`,
        role: 'coach',
        text: 'Ván mới bắt đầu! Bạn cứ thoải mái chọn khai cuộc quen thuộc, anh luôn sẵn sàng góp ý cho từng nước đi.',
        source: 'lesson',
        timestamp: Date.now(),
      },
    ]);
    if (voice.autoSpeak) {
      void voice.speak('Ván mới bắt đầu! Bạn cứ thoải mái chọn khai cuộc quen thuộc nhé.');
    }
  }, [voice]);

  const handlePlayMove = useCallback(
    (move: { from: string; to: string; promotion?: PieceType }) => {
      if (isAiMoving || playChess.isGameOver() || playChess.turn() !== 'w') return false;
      const beforeFen = playChess.fen();
      const prevEval = playEval;
      const nextChess = new Chess(beforeFen);
      const played = nextChess.move(move);
      if (!played) return false;

      const afterFen = nextChess.fen();
      const moveNumber = Math.ceil((playSanMoves.length + 1) / 2);
      const playedUci = `${played.from}${played.to}${played.promotion ?? ''}`;

      setPlayChess(nextChess);
      setPlayFen(afterFen);
      setPlayLastMove({ from: played.from, to: played.to });
      setPlayLastMoverIsAi(false);
      setPlaySanMoves((prev) => [...prev, played.san]);
      setActiveArrows([]);

      playChessSound(
        classifyMoveSoundKind({
          inCheck: nextChess.inCheck(),
          flags: played.flags,
          captured: played.captured,
          san: played.san,
        }),
        settings.soundEnabled,
      );

      if (nextChess.isGameOver()) {
        playChessSound('gameover', settings.soundEnabled);
        const endMsg = nextChess.isCheckmate()
          ? 'Chúc mừng bạn! Bạn đã chiếu hết anh Trung rồi, một ván cờ rất bản lĩnh!'
          : 'Ván cờ kết thúc hòa rồi. Cả hai anh em đã có một thế trận rất cân bằng!';
        pushPlayCoachMessage({ text: endMsg, source: 'lesson' });
        return true;
      }

      // Trigger Stockfish response with human-paced thinking delay
      setIsAiMoving(true);
      const startTime = Date.now();
      const minThinkMs = 1100 + Math.floor(Math.random() * 420);

      void (async () => {
        // First get Stockfish best move for Black (Trung) and eval after player's move
        const aiSearch = await evaluateFenWithStockfish(afterFen, {
          depth: selectedStrength.depth,
          moveTimeMs: selectedStrength.moveTimeMs,
          skillLevel: selectedStrength.skillLevel,
          limitStrength: selectedStrength.limitStrength,
          uciElo: selectedStrength.uciElo,
        });

        if (isUnmountedRef.current || !aiSearch?.bestMove) {
          if (!isUnmountedRef.current) setIsAiMoving(false);
          return;
        }

        const elapsed = Date.now() - startTime;
        const waitMs = Math.max(0, minThinkMs - elapsed);

        aiDelayTimerRef.current = window.setTimeout(() => {
          if (isUnmountedRef.current) return;
          const replyChess = new Chess(afterFen);
          const aiFrom = aiSearch.bestMove.slice(0, 2);
          const aiTo = aiSearch.bestMove.slice(2, 4);
          const aiPromo = aiSearch.bestMove.length > 4 ? (aiSearch.bestMove[4] as PieceType) : undefined;
          const aiMoved = replyChess.move({ from: aiFrom, to: aiTo, promotion: aiPromo });
          if (!aiMoved) {
            setIsAiMoving(false);
            return;
          }

          const finalFen = replyChess.fen();
          setPlayChess(replyChess);
          setPlayFen(finalFen);
          setPlayLastMove({ from: aiMoved.from, to: aiMoved.to });
          setPlayLastMoverIsAi(true);
          setPlaySanMoves((prev) => [...prev, aiMoved.san]);
          setPlayEval(aiSearch.score);
          setIsAiMoving(false);

          playChessSound(
            classifyMoveSoundKind({
              inCheck: replyChess.inCheck(),
              flags: aiMoved.flags,
              captured: aiMoved.captured,
              san: aiMoved.san,
            }),
            settings.soundEnabled,
          );
          if (replyChess.isGameOver()) {
            playChessSound('gameover', settings.soundEnabled);
          }

          // Check player move quality for contextual arrow & feedback
          const evalAfterPlayer = aiSearch.score;
          const bestBefore = playBestMove;
          const cpResult = classifyMove({
            playedUci,
            bestMoveUci: bestBefore?.uci ?? playedUci,
            evalBeforeWhite: prevEval,
            evalAfterWhite: evalAfterPlayer,
            mover: 'w',
            isBook: moveNumber <= 3,
            fenBefore: beforeFen,
          });

          // Find a quick best suggestion for the player's next turn (or previous blunder arrow)
          const fallbackArrows: TrungArrow[] =
            (cpResult.classification === 'mistake' || cpResult.classification === 'blunder') && bestBefore?.uci
              ? [{ from: bestBefore.uci.slice(0, 2), to: bestBefore.uci.slice(2, 4), role: 'best' }]
              : [];

          const fallbackNote = generateRuleBasedVietnameseExplanation({
            moveNumber,
            color: 'w',
            san: played.san,
            uci: playedUci,
            bestMoveSan: bestBefore?.san ?? played.san,
            bestMoveUci: bestBefore?.uci ?? playedUci,
            fenBefore: beforeFen,
            fenAfter: afterFen,
            evalBefore: prevEval,
            evalAfter: evalAfterPlayer,
            cpLoss: cpResult.cpLoss,
            classification: cpResult.classification,
          });

          // Save next turn hint lazily
          void evaluateFenWithStockfish(finalFen, { depth: 8, moveTimeMs: 300 }).then((nextHint) => {
            if (!isUnmountedRef.current && nextHint?.bestMove) {
              setPlayBestMove({
                uci: nextHint.bestMove,
                san: uciToSanSafe(finalFen, nextHint.bestMove, Chess),
                pv: nextHint.pv,
              });
            }
          });

          // Provide automatic Trung spoken comment on notable moves, blunders, or every second move to stay pleasant
          const shouldComment =
            replyChess.isGameOver() ||
            cpResult.classification === 'blunder' ||
            cpResult.classification === 'mistake' ||
            cpResult.classification === 'brilliant' ||
            cpResult.classification === 'great' ||
            moveNumber === 1 ||
            moveNumber % 3 === 0;

          if (replyChess.isGameOver()) {
            pushPlayCoachMessage({
              text: replyChess.isCheckmate()
                ? 'Ván này anh Trung vừa chiếu hết rồi, nhưng đừng nản nhé! Bấm "Phân tích ván này" để hai anh em xem lại chỗ nào rút kinh nghiệm được.'
                : 'Hòa rồi! Bạn phòng thủ kiên cường lắm.',
              source: 'lesson',
              arrows: fallbackArrows,
            });
          } else if (shouldComment) {
            void askTrungAboutPosition({
              targetMode: 'play',
              fen: finalFen,
              lastMove: { san: played.san, uci: playedUci, color: 'w', moveNumber },
              evalScore: evalAfterPlayer,
              bestMove: bestBefore ? { san: bestBefore.san, uci: bestBefore.uci } : undefined,
              pv: aiSearch.pv,
              cpLoss: cpResult.cpLoss,
              classification: cpResult.classification,
              history: playMessages,
              fallbackText: fallbackNote,
              fallbackArrows,
            });
          } else if (fallbackArrows.length > 0) {
            setActiveArrows(fallbackArrows);
          }
        }, waitMs);
      })();

      return true;
    },
    [
      askTrungAboutPosition,
      evaluateFenWithStockfish,
      isAiMoving,
      playBestMove,
      playChess,
      playEval,
      playMessages,
      playSanMoves.length,
      pushPlayCoachMessage,
      selectedStrength,
      settings.soundEnabled,
    ],
  );

  const handlePlayHint = async () => {
    if (isAiMoving || playChess.isGameOver()) return;
    const res = await evaluateFenWithStockfish(playFen, { depth: 10, moveTimeMs: 420 });
    if (!res?.bestMove || isUnmountedRef.current) return;
    const san = uciToSanSafe(playFen, res.bestMove, Chess);
    setPlayBestMove({ uci: res.bestMove, san, pv: res.pv });
    const arrows: TrungArrow[] = [
      { from: res.bestMove.slice(0, 2), to: res.bestMove.slice(2, 4), role: 'best' },
    ];
    setActiveArrows(arrows);
    pushPlayCoachMessage({
      text: `Anh gợi ý bạn cân nhắc nước ${san} nhé. Mũi tên xanh lá trên bàn cờ đang chỉ hướng đó.`,
      source: 'stockfish_local',
      arrows,
    });
  };

  const handlePlayUndo = () => {
    if (isAiMoving) {
      if (aiDelayTimerRef.current) {
        window.clearTimeout(aiDelayTimerRef.current);
        aiDelayTimerRef.current = null;
      }
      engineRef.current?.stop();
      setIsAiMoving(false);
    }
    const history = playChess.history({ verbose: true });
    if (history.length === 0) return;
    const stepsBack = history[history.length - 1].color === 'b' && history.length >= 2 ? 2 : 1;
    const rewound = new Chess();
    for (let i = 0; i < history.length - stepsBack; i++) {
      rewound.move(history[i]);
    }
    const prevLast = history[history.length - stepsBack - 1];
    setPlayChess(rewound);
    setPlayFen(rewound.fen());
    setPlayLastMove(prevLast ? { from: prevLast.from, to: prevLast.to } : null);
    setPlaySanMoves(rewound.history());
    setActiveArrows([]);
  };

  const handleSendPlayChat = (userText: string) => {
    const userMsg: TrungChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: userText,
      timestamp: Date.now(),
    };
    const nextHist = [...playMessages, userMsg];
    setPlayMessages(nextHist);

    void (async () => {
      const quick = await evaluateFenWithStockfish(playFen, { depth: 9, moveTimeMs: 380 });
      const bestMoveObj = quick?.bestMove
        ? { uci: quick.bestMove, san: uciToSanSafe(playFen, quick.bestMove, Chess) }
        : playBestMove ?? undefined;
      if (bestMoveObj) {
        setPlayBestMove({ ...bestMoveObj, pv: quick?.pv ?? [] });
      }
      const fallbackArrows: TrungArrow[] = bestMoveObj
        ? [{ from: bestMoveObj.uci.slice(0, 2), to: bestMoveObj.uci.slice(2, 4), role: 'best' }]
        : [];
      const fallbackText = bestMoveObj
        ? `Theo Stockfish 19 cục bộ, đánh giá hiện tại là ${formatScore(quick?.score ?? playEval)}. Phương án đáng cân nhắc nhất là ${bestMoveObj.san}.`
        : `Đánh giá thế cờ hiện tại từ Stockfish 19 cục bộ là ${formatScore(quick?.score ?? playEval)}. Bạn có thể bấm "Gợi ý" để xem mũi tên nước tối ưu nhé.`;

      await askTrungAboutPosition({
        targetMode: 'play',
        fen: playFen,
        userMessage: userText,
        evalScore: quick?.score ?? playEval,
        bestMove: bestMoveObj,
        pv: quick?.pv,
        history: nextHist,
        fallbackText,
        fallbackArrows,
      });
    })();
  };

  const handleAnalyzeCurrentPlayGame = () => {
    const pgn = playChess.pgn();
    setMode('analyze');
    if (pgn.trim()) {
      loadPgnOrFen(pgn);
    }
  };

  // ========================= LESSON MODE =========================
  const loadLesson = useCallback(
    (lesson: TrungLesson, speakIntro = true) => {
      voice.stop();
      setActiveLessonId(lesson.id);
      setLessonFen(lesson.initialFen);
      setLessonLastMove(null);
      setLessonCompletedCurrent(false);
      setLessonFeedback(lesson.introText);
      setLessonFeedbackTone('neutral');
      setOrientation(lesson.orientation);
      setActiveArrows(lesson.introArrows ?? []);
      if (speakIntro && voice.autoSpeak) {
        void voice.speak(lesson.introText);
      }
    },
    [voice],
  );

  const handleLessonMove = (move: { from: string; to: string; promotion?: PieceType }) => {
    if (lessonCompletedCurrent) return false;
    const chess = new Chess(lessonFen);
    const played = chess.move(move);
    if (!played) return false;

    const matched = activeStep.expectedMoves.find(
      (em) =>
        em.from === played.from &&
        em.to === played.to &&
        (!em.promotion || em.promotion === played.promotion),
    );

    if (matched) {
      setLessonFen(chess.fen());
      setLessonLastMove({ from: played.from, to: played.to });
      setLessonCompletedCurrent(true);
      setLessonFeedback(activeStep.successText);
      setLessonFeedbackTone('success');
      setActiveArrows(activeStep.arrows ?? []);

      playChessSound(
        classifyMoveSoundKind({
          inCheck: chess.inCheck(),
          flags: played.flags,
          captured: played.captured,
          san: played.san,
        }),
        settings.soundEnabled,
      );

      const nextCompleted = Array.from(new Set([...completedLessons, activeLesson.id]));
      setCompletedLessons(nextCompleted);
      saveCompletedLessons(firebaseUser?.uid, nextCompleted);

      if (voice.autoSpeak) {
        void voice.speak(activeStep.successText);
      }
      return true;
    }

    // Wrong move — gentle encouraging feedback & snap back
    const retryText = `Chưa đúng rồi, nhưng không sao đâu! ${activeStep.hint}`;
    setLessonFeedback(retryText);
    setLessonFeedbackTone('retry');
    if (activeLesson.introArrows?.length) {
      setActiveArrows(activeLesson.introArrows);
    }
    if (voice.autoSpeak) {
      void voice.speak(retryText);
    }
    return false;
  };

  const handleNextLesson = () => {
    const idx = TRUNG_LESSONS.findIndex((l) => l.id === activeLesson.id);
    const next = TRUNG_LESSONS[(idx + 1) % TRUNG_LESSONS.length];
    loadLesson(next, true);
  };

  // ========================= ANALYZE MODE =========================
  const loadPgnOrFen = useCallback((rawInput: string) => {
    const clean = rawInput.trim();
    if (!clean) {
      setAnalyzeInputError('Bạn vui lòng dán biên bản PGN hoặc chuỗi FEN hợp lệ.');
      return;
    }
    setAnalyzeInputError(null);
    setActiveArrows([]);

    // Try FEN first
    if (clean.split('/').length === 8 && !clean.includes('1.')) {
      try {
        const chess = new Chess(clean);
        setAnalyzeNodes([{ fen: chess.fen(), moveNumber: 0 }]);
        setAnalyzeIdx(0);
        setAnalyzeEval(null);
        setAnalyzeBestMove(null);
        return;
      } catch {
        setAnalyzeInputError('Chuỗi FEN không hợp lệ. Vui lòng kiểm tra lại.');
        return;
      }
    }

    // Try PGN
    try {
      const chess = new Chess();
      chess.loadPgn(clean);
      const history = chess.history({ verbose: true });
      const replay = new Chess();
      const nodes: AnalysisNode[] = [{ fen: replay.fen(), moveNumber: 0 }];
      history.forEach((mv, idx) => {
        replay.move(mv);
        nodes.push({
          fen: replay.fen(),
          san: mv.san,
          uci: `${mv.from}${mv.to}${mv.promotion ?? ''}`,
          from: mv.from,
          to: mv.to,
          color: mv.color,
          moveNumber: Math.floor(idx / 2) + 1,
        });
      });
      setAnalyzeNodes(nodes);
      setAnalyzeIdx(Math.min(1, nodes.length - 1));
      setAnalyzeEval(null);
      setAnalyzeBestMove(null);
    } catch {
      setAnalyzeInputError('Không thể đọc PGN hoặc FEN này. Bạn thử kiểm tra lại định dạng nhé.');
    }
  }, []);

  // Run Stockfish whenever analyze step changes
  useEffect(() => {
    if (mode !== 'analyze') return;
    let cancelled = false;
    const node = analyzeNodes[analyzeIdx];
    if (!node) return;
    const prevNode = analyzeIdx > 0 ? analyzeNodes[analyzeIdx - 1] : null;

    setIsAnalyzingPos(true);
    setAnalyzeEval(null);
    setAnalyzeEvalBefore(null);
    setAnalyzeBestMove(null);
    setActiveArrows([]);

    void (async () => {
      if (prevNode) {
        const beforeRes = await evaluateFenWithStockfish(prevNode.fen, { depth: 10, moveTimeMs: 420 });
        if (cancelled) return;
        if (beforeRes) {
          setAnalyzeEvalBefore(beforeRes.score);
          const bestSan = uciToSanSafe(prevNode.fen, beforeRes.bestMove, Chess);
          setAnalyzeBestMove({ uci: beforeRes.bestMove, san: bestSan, pv: beforeRes.pv });
          const arrows: TrungArrow[] = [
            { from: beforeRes.bestMove.slice(0, 2), to: beforeRes.bestMove.slice(2, 4), role: 'best' },
          ];
          if (node.uci && node.uci !== beforeRes.bestMove) {
            arrows.push({ from: node.from!, to: node.to!, role: 'threat' });
          }
          setActiveArrows(arrows);
        }
      }
      const res = await evaluateFenWithStockfish(node.fen, { depth: 10, moveTimeMs: 420 });
      if (cancelled) return;
      if (res) {
        setAnalyzeEval(res.score);
        setAnalyzeDepth(res.depth);
        if (!prevNode && res.bestMove) {
          const bestSan = uciToSanSafe(node.fen, res.bestMove, Chess);
          setAnalyzeBestMove({ uci: res.bestMove, san: bestSan, pv: res.pv });
          setActiveArrows([{ from: res.bestMove.slice(0, 2), to: res.bestMove.slice(2, 4), role: 'best' }]);
        }
      }
      setIsAnalyzingPos(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [analyzeIdx, analyzeNodes, evaluateFenWithStockfish, mode]);

  const handleAskTrungExplainCurrentNode = () => {
    const prevNode = analyzeIdx > 0 ? analyzeNodes[analyzeIdx - 1] : null;
    const node = currentAnalyzeNode;
    if (!node) return;

    const evalAfter = analyzeEval ?? { type: 'cp', value: 0 };
    const evalBefore = analyzeEvalBefore ?? evalAfter;
    const cpResult =
      prevNode && node.uci && node.color
        ? classifyMove({
            playedUci: node.uci,
            bestMoveUci: analyzeBestMove?.uci ?? node.uci,
            evalBeforeWhite: evalBefore,
            evalAfterWhite: evalAfter,
            mover: node.color,
            isBook: node.moveNumber <= 3,
            fenBefore: prevNode.fen,
          })
        : null;

    const fallbackText =
      prevNode && node.san && node.uci && node.color && cpResult
        ? generateRuleBasedVietnameseExplanation({
            moveNumber: node.moveNumber,
            color: node.color,
            san: node.san,
            uci: node.uci,
            bestMoveSan: analyzeBestMove?.san ?? node.san,
            bestMoveUci: analyzeBestMove?.uci ?? node.uci,
            fenBefore: prevNode.fen,
            fenAfter: node.fen,
            evalBefore,
            evalAfter,
            cpLoss: cpResult.cpLoss,
            classification: cpResult.classification,
          })
        : analyzeBestMove
        ? `Thế cờ hiện tại có đánh giá ${formatScore(evalAfter)}. Stockfish 19 gợi ý nước ${analyzeBestMove.san}.`
        : 'Đang chờ Stockfish 19 hoàn tất đánh giá thế cờ này.';

    const fallbackArrows: TrungArrow[] = analyzeBestMove
      ? [{ from: analyzeBestMove.uci.slice(0, 2), to: analyzeBestMove.uci.slice(2, 4), role: 'best' }]
      : [];

    void askTrungAboutPosition({
      targetMode: 'analyze',
      fen: node.fen,
      lastMove: node.san ? { san: node.san, uci: node.uci ?? '', color: node.color ?? 'w', moveNumber: node.moveNumber } : undefined,
      evalScore: evalAfter,
      bestMove: analyzeBestMove ? { san: analyzeBestMove.san, uci: analyzeBestMove.uci } : undefined,
      pv: analyzeBestMove?.pv,
      cpLoss: cpResult?.cpLoss,
      classification: cpResult?.classification,
      history: analyzeMessages,
      fallbackText,
      fallbackArrows,
    });
  };

  const handleSendAnalyzeChat = (userText: string) => {
    const userMsg: TrungChatMessage = {
      id: `anl-u-${Date.now()}`,
      role: 'user',
      text: userText,
      timestamp: Date.now(),
    };
    const nextHist = [...analyzeMessages, userMsg];
    setAnalyzeMessages(nextHist);

    const fallbackText = analyzeBestMove
      ? `Theo Stockfish 19 cục bộ, đánh giá hiện tại là ${formatScore(analyzeEval ?? { type: 'cp', value: 0 })}, nước mạnh nhất đề xuất là ${analyzeBestMove.san}.`
      : `Thế cờ đang có đánh giá ${formatScore(analyzeEval ?? { type: 'cp', value: 0 })}. Bạn bấm nút tua nước đi để Stockfish 19 tính sâu hơn nhé.`;
    const fallbackArrows: TrungArrow[] = analyzeBestMove
      ? [{ from: analyzeBestMove.uci.slice(0, 2), to: analyzeBestMove.uci.slice(2, 4), role: 'best' }]
      : [];

    void askTrungAboutPosition({
      targetMode: 'analyze',
      fen: currentAnalyzeNode.fen,
      userMessage: userText,
      lastMove: currentAnalyzeNode.san
        ? {
            san: currentAnalyzeNode.san,
            uci: currentAnalyzeNode.uci ?? '',
            color: currentAnalyzeNode.color ?? 'w',
            moveNumber: currentAnalyzeNode.moveNumber,
          }
        : undefined,
      evalScore: analyzeEval ?? undefined,
      bestMove: analyzeBestMove ? { san: analyzeBestMove.san, uci: analyzeBestMove.uci } : undefined,
      pv: analyzeBestMove?.pv,
      history: nextHist,
      fallbackText,
      fallbackArrows,
    });
  };

  // Determine board props for current mode
  const boardFen = mode === 'play' ? playFen : mode === 'lesson' ? lessonFen : currentAnalyzeNode.fen;
  const boardLastMove =
    mode === 'play'
      ? playLastMove
      : mode === 'lesson'
      ? lessonLastMove
      : currentAnalyzeNode.from && currentAnalyzeNode.to
      ? { from: currentAnalyzeNode.from, to: currentAnalyzeNode.to }
      : null;
  const boardInteractive = mode === 'play' ? !isAiMoving && !playChess.isGameOver() : mode === 'lesson' ? !lessonCompletedCurrent : false;
  const boardAllowedColors: PieceColor[] =
    mode === 'lesson' ? [activeLesson.orientation] : ['w'];
  const boardMoveDurationMs =
    settings.animationSpeed === 'none'
      ? 0
      : mode === 'play' && playLastMoverIsAi
      ? settings.animationSpeed === 'fast'
        ? 300
        : 520
      : settings.animationSpeed === 'fast'
      ? 190
      : 340;

  const progressPercent = Math.round((completedLessons.length / TRUNG_LESSONS.length) * 100);
  const isGeminiUnavailable = geminiChatUnavailable || voice.geminiUnavailable;
  const voiceModeLabel = isGeminiUnavailable
    ? voice.hasBrowserViVoice
      ? 'Giọng trình duyệt'
      : 'Chỉ hiện văn bản'
    : 'Giọng nam tiếng Việt';

  return (
    <div className="space-y-4 lg:space-y-3">
      {/* Studio Header with Coach Trung portrait & voice controls */}
      <header className="pb-3 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <CoachTrungAvatar size={48} speaking={voice.isSpeaking} />
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-xl sm:text-[26px] font-semibold text-[#F2F0EC] leading-tight truncate">
                Huấn luyện viên Trung
              </h1>
              <VoiceWaveform active={voice.isSpeaking} />
            </div>
            <p className="text-[12px] text-[#848E9E] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{voiceModeLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Ấm áp, khích lệ</span>
              <span aria-hidden="true">·</span>
              <span>{isGeminiUnavailable ? 'Stockfish 19 cục bộ' : 'Phân tích Stockfish 19'}</span>
            </p>
          </div>
        </div>

        {/* Voice Controls Strip */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => voice.setAutoSpeak(!voice.autoSpeak)}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-[6px] border text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
              voice.autoSpeak
                ? 'border-[#4092FF]/55 bg-[#1D72F3]/12 text-[#DDE9FA]'
                : 'border-white/[0.1] text-[#848E9E] hover:text-[#F2F0EC]'
            }`}
          >
            {voice.autoSpeak ? <Volume2 className="w-3.5 h-3.5 text-[#4092FF]" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{voice.autoSpeak ? 'Tự đọc: Bật' : 'Tự đọc: Tắt'}</span>
          </button>

          <select
            aria-label="Chọn tông giọng nam"
            value={voice.voice}
            onChange={(e) => voice.setVoice(e.target.value as MaleVoiceId)}
            className="bg-[#0D121C] border border-white/[0.1] rounded-[6px] px-2 py-1.5 text-[12px] text-[#E6E4DF] focus:outline-none focus:border-[#4092FF] min-h-[36px] cursor-pointer"
          >
            {VOICE_OPTIONS.map((v) => (
              <option key={v.id} value={v.id}>
                Giọng: {v.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Tốc độ giọng nói"
            value={voice.rate}
            onChange={(e) => voice.setRate(Number(e.target.value))}
            className="bg-[#0D121C] border border-white/[0.1] rounded-[6px] px-2 py-1.5 text-[12px] text-[#E6E4DF] font-mono-num focus:outline-none focus:border-[#4092FF] min-h-[36px] cursor-pointer"
          >
            {RATE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r.toFixed(r === 1 ? 1 : r === 1.15 ? 2 : 1)}x
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* 3-Mode Segmented Switcher */}
      <nav aria-label="Chế độ HLV Trung" className="flex sm:inline-flex w-full sm:w-auto p-1 rounded-[8px] bg-[#0D121C] border border-white/[0.08]">
        <button
          type="button"
          onClick={() => handleSwitchMode('play')}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-[6px] text-[12.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
            mode === 'play'
              ? 'bg-[#1D72F3] text-[#F8FAFC]'
              : 'text-[#8E97A6] hover:text-[#F2F0EC]'
          }`}
        >
          <Swords className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Đấu cờ</span>
          <span className="hidden sm:inline">Đấu cùng Trung</span>
        </button>
        <button
          type="button"
          onClick={() => handleSwitchMode('lesson')}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-[6px] text-[12.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
            mode === 'lesson'
              ? 'bg-[#1D72F3] text-[#F8FAFC]'
              : 'text-[#8E97A6] hover:text-[#F2F0EC]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>Bài học ({completedLessons.length}/{TRUNG_LESSONS.length})</span>
        </button>
        <button
          type="button"
          onClick={() => handleSwitchMode('analyze')}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-[6px] text-[12.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
            mode === 'analyze'
              ? 'bg-[#1D72F3] text-[#F8FAFC]'
              : 'text-[#8E97A6] hover:text-[#F2F0EC]'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Phân tích</span>
          <span className="hidden sm:inline">Phân tích nước đi</span>
        </button>
      </nav>

      {/* Main Two-Zone Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)] gap-6 lg:gap-7 items-start">
        {/* Left Zone: Interactive Chessboard Stage */}
        <div className="flex flex-col gap-2.5 min-w-0 ch-board-fit-coach mx-auto lg:mx-0">
          {/* Top player / status strip */}
          <div className="w-full max-w-[496px] ch-board-fit-coach mx-auto lg:mx-0 flex items-center justify-between gap-3 px-0.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {mode === 'play' ? (
                <>
                  <CoachTrungAvatar size={28} speaking={voice.isSpeaking} />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[#F2F0EC] truncate">
                      HLV Trung · {selectedStrength.label}
                    </p>
                    {isAiMoving && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11.5px] text-[#6BB0FF]">Đang suy nghĩ</span>
                        <span className="inline-flex items-center gap-0.5">
                          <span className="w-1 h-1 rounded-full bg-[#4092FF] ch-think-dot" />
                          <span className="w-1 h-1 rounded-full bg-[#4092FF] ch-think-dot" style={{ animationDelay: '150ms' }} />
                          <span className="w-1 h-1 rounded-full bg-[#4092FF] ch-think-dot" style={{ animationDelay: '300ms' }} />
                        </span>
                      </div>
                    )}
                  </div>
                </>
              ) : mode === 'lesson' ? (
                <div className="min-w-0">
                  <p className="text-[11.5px] text-[#CBB47E]">{activeLesson.stageTitle}</p>
                  <p className="text-[14px] font-semibold text-[#F2F0EC] truncate">
                    Bài {activeLesson.order}. {activeLesson.title}
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-[13px] font-medium text-[#F2F0EC]">
                    {isAnalyzingPos
                      ? 'Stockfish 19 đang tính...'
                      : analyzeEval
                      ? `Đánh giá: ${formatScore(analyzeEval)}`
                      : 'Sẵn sàng phân tích'}
                  </span>
                  {analyzeDepth > 0 && !isAnalyzingPos && (
                    <span className="text-[11.5px] text-[#6E7786] font-mono-num">
                      Độ sâu {analyzeDepth}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {mode === 'play' && (
                <span className="text-[12px] font-mono-num text-[#9EBCE8]">
                  {formatScore(playEval)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                title="Xoay bàn cờ"
                aria-label="Xoay bàn cờ"
                className="p-2 rounded-[6px] border border-white/[0.08] text-[#8E97A6] hover:text-[#F2F0EC] hover:border-white/20 transition-colors cursor-pointer"
              >
                <FlipVertical2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Board Container */}
          <div className="w-full max-w-[496px] ch-board-fit-coach mx-auto lg:mx-0">
            <Chessboard
              fen={boardFen}
              orientation={orientation}
              interactive={boardInteractive}
              allowedColors={boardAllowedColors}
              lastMove={boardLastMove}
              arrows={toBoardArrows(activeArrows)}
              boardTheme={settings.boardTheme}
              pieceStyle={settings.pieceStyle}
              showCoordinates={settings.showCoordinates}
              showLegalMoves={settings.showLegalMoves}
              highlightLastMove={settings.highlightLastMove}
              autoQueen={mode === 'lesson' ? true : settings.autoQueen}
              animationSpeed={settings.animationSpeed}
              moveDurationMs={boardMoveDurationMs}
              onMove={mode === 'play' ? handlePlayMove : mode === 'lesson' ? handleLessonMove : undefined}
              sizeClassName="w-full"
            />
          </div>

          {/* Mode-specific Controls Under Board */}
          {mode === 'play' && (
            <div className="w-full max-w-[496px] ch-board-fit-coach flex flex-wrap lg:flex-nowrap items-center justify-between gap-1.5 pt-0.5">
              <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePlayHint}
                  disabled={isAiMoving || playChess.isGameOver()}
                  className="ch-btn-ghost rounded-[6px] px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#34D399]" />
                  Gợi ý
                </button>
                <button
                  type="button"
                  onClick={handlePlayUndo}
                  disabled={playSanMoves.length === 0}
                  className="ch-btn-ghost rounded-[6px] px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Đi lại
                </button>
                <button
                  type="button"
                  onClick={handleStartNewPlayGame}
                  className="ch-btn-ghost rounded-[6px] px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Ván mới
                </button>
              </div>

              <div className="flex items-center gap-1.5 min-w-0">
                <select
                  aria-label="Độ khó HLV Trung"
                  value={strengthId}
                  onChange={(e) => setStrengthId(e.target.value)}
                  className="bg-[#0D121C] border border-white/[0.1] rounded-[6px] px-2 py-1.5 text-[11.5px] text-[#E6E4DF] focus:outline-none focus:border-[#4092FF] cursor-pointer max-w-[140px] truncate"
                >
                  {TRUNG_STRENGTHS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>

                {playSanMoves.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAnalyzeCurrentPlayGame}
                    className="text-[12px] text-[#6BB0FF] hover:text-[#98C8FF] px-1.5 py-1.5 whitespace-nowrap cursor-pointer"
                  >
                    Phân tích
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === 'analyze' && (
            <div className="w-full max-w-[496px] ch-board-fit-coach space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAnalyzeIdx(0)}
                    disabled={analyzeIdx === 0}
                    aria-label="Về nước đầu"
                    className="p-2 rounded-[6px] border border-white/[0.08] text-[#E6E4DF] disabled:opacity-35 hover:border-white/25 cursor-pointer"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalyzeIdx((i) => Math.max(0, i - 1))}
                    disabled={analyzeIdx === 0}
                    aria-label="Nước trước"
                    className="p-2 rounded-[6px] border border-white/[0.08] text-[#E6E4DF] disabled:opacity-35 hover:border-white/25 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 text-[12.5px] font-mono-num text-[#929AA8] tabular-nums">
                    {analyzeIdx}/{Math.max(0, analyzeNodes.length - 1)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAnalyzeIdx((i) => Math.min(analyzeNodes.length - 1, i + 1))}
                    disabled={analyzeIdx >= analyzeNodes.length - 1}
                    aria-label="Nước tiếp theo"
                    className="p-2 rounded-[6px] border border-white/[0.08] text-[#E6E4DF] disabled:opacity-35 hover:border-white/25 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalyzeIdx(analyzeNodes.length - 1)}
                    disabled={analyzeIdx >= analyzeNodes.length - 1}
                    aria-label="Tới nước cuối"
                    className="p-2 rounded-[6px] border border-white/[0.08] text-[#E6E4DF] disabled:opacity-35 hover:border-white/25 cursor-pointer"
                  >
                    <ChevronsRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAskTrungExplainCurrentNode}
                  disabled={isCoachThinking || isAnalyzingPos}
                  className="ch-btn-primary rounded-[6px] px-3.5 py-2 text-[12.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  {isCoachThinking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                  Nhờ Trung phân tích
                </button>
              </div>

              {analyzeNodes.length > 1 && (
                <div className="flex flex-wrap gap-1.5 pt-1 max-h-24 overflow-y-auto ch-scroll">
                  {analyzeNodes.slice(1).map((n, idx) => {
                    const stepIdx = idx + 1;
                    const active = stepIdx === analyzeIdx;
                    return (
                      <button
                        key={stepIdx}
                        type="button"
                        onClick={() => setAnalyzeIdx(stepIdx)}
                        className={`px-2 py-1 rounded-[4px] text-[12px] font-mono-num transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1D72F3] text-[#F8FAFC]'
                            : 'text-[#8E97A6] hover:text-[#F2F0EC] hover:bg-white/[0.06]'
                        }`}
                      >
                        {n.color === 'w' ? `${n.moveNumber}.` : ''} {n.san}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Arrow color legend */}
          <div className="max-w-[496px] flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#6E7786] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-[#34D399]" />
              Nước tối ưu
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-[#4092FF]" />
              Kế hoạch
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-[#E0B354]" />
              Cảnh báo / Đe dọa
            </span>
          </div>
        </div>

        {/* Right Zone: Coach Trung Panel */}
        <aside className="ch-card p-5 flex flex-col gap-4 min-w-0">
          {/* Play Panel */}
          {mode === 'play' && (
            <>
              <div className="pb-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#F2F0EC]">Trò chuyện cùng Trung</h2>
                  <p className="text-[12px] text-[#7D8696] mt-0.5">
                    {playSanMoves.length === 0
                      ? 'Sẵn sàng cho nước mở màn của bạn'
                      : `Đã đi ${Math.ceil(playSanMoves.length / 2)} nước · ${playChess.turn() === 'w' ? 'Lượt của bạn' : 'Lượt anh Trung'}`}
                  </p>
                </div>
                {playBestMove && !isAiMoving && (
                  <span className="text-[12px] font-mono-num text-[#34D399] whitespace-nowrap">
                    Gợi ý: {playBestMove.san}
                  </span>
                )}
              </div>

              <TrungChatPanel
                messages={playMessages}
                isCoachThinking={isCoachThinking}
                chatError={chatError}
                quickPrompts={PLAY_QUICK_PROMPTS}
                voiceState={voice}
                onSendMessage={handleSendPlayChat}
                onShowArrows={(arrows) => setActiveArrows(arrows)}
                onDismissError={() => setChatError(null)}
              />
            </>
          )}

          {/* Lesson Panel */}
          {mode === 'lesson' && (
            <>
              {/* Active lesson feedback box */}
              <div className="space-y-3 pb-4 border-b border-white/[0.08]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-[0.16em] text-[#CBB47E]">
                      Mục tiêu bài học
                    </p>
                    <p className="text-[13.5px] text-[#E6E4DF] mt-1 leading-relaxed">
                      {activeLesson.goal}
                    </p>
                  </div>
                  <VoiceControlButton
                    text={lessonFeedback}
                    isThisActive={voice.activeText === lessonFeedback.trim()}
                    isLoading={voice.isLoading}
                    isSpeaking={voice.isSpeaking}
                    onPlay={() => voice.speak(lessonFeedback, { force: true })}
                    onStop={voice.stop}
                  />
                </div>

                <div
                  className={`rounded-[6px] p-3.5 text-[13px] leading-[1.6] border ${
                    lessonFeedbackTone === 'success'
                      ? 'bg-[#34D399]/10 border-[#34D399]/30 text-[#CCF7E6]'
                      : lessonFeedbackTone === 'retry'
                      ? 'bg-[#E0B354]/10 border-[#E0B354]/30 text-[#F3DCB0]'
                      : 'bg-[#111724] border-white/[0.08] text-[#DDE2EC]'
                  }`}
                >
                  {lessonFeedback}
                </div>

                {voice.error && (
                  <p className="text-[12px] text-[#E8C97F]">{voice.error}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const hintText = activeStep.hint;
                      setLessonFeedback(hintText);
                      setLessonFeedbackTone('neutral');
                      if (activeLesson.introArrows?.length) setActiveArrows(activeLesson.introArrows);
                      if (voice.autoSpeak) void voice.speak(hintText, { force: true });
                    }}
                    className="ch-btn-ghost rounded-[6px] px-3 py-2 text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-[#E0B354]" />
                    Gợi ý
                  </button>
                  <button
                    type="button"
                    onClick={() => loadLesson(activeLesson, false)}
                    className="ch-btn-ghost rounded-[6px] px-3 py-2 text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Làm lại
                  </button>
                  {lessonCompletedCurrent && (
                    <button
                      type="button"
                      onClick={handleNextLesson}
                      className="ch-btn-primary rounded-[6px] px-4 py-2 text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                    >
                      Bài tiếp theo
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Progress summary */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#8E97A6]">Tiến độ lộ trình</span>
                  <span className="font-mono-num text-[#CBB47E] tabular-nums">
                    {completedLessons.length}/{TRUNG_LESSONS.length} ({progressPercent}%)
                  </span>
                </div>
                <div className="h-1 w-full bg-white/[0.06] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#CBB47E] transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Stage filter chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all' as const, label: `Tất cả (${TRUNG_LESSONS.length})` },
                  { id: 'beginner' as const, label: 'Nhập môn' },
                  { id: 'opening' as const, label: 'Khai cuộc' },
                  { id: 'tactics' as const, label: 'Chiến thuật' },
                  { id: 'endgame' as const, label: 'Tàn cuộc' },
                ].map((chip) => {
                  const active = lessonStageFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setLessonStageFilter(chip.id)}
                      className={`rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1D72F3]/18 border-[#4092FF]/60 text-[#DCEBFF]'
                          : 'bg-white/[0.02] border-white/[0.08] text-[#8E97A6] hover:text-[#E6E4DF] hover:border-white/[0.18]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {/* 4-Stage Curriculum List */}
              <div className="max-h-[340px] overflow-y-auto ch-scroll space-y-5 pr-1">
                {LESSON_STAGES.filter(
                  (stage) => lessonStageFilter === 'all' || stage.id === lessonStageFilter,
                ).map((stage) => {
                  const items = TRUNG_LESSONS.filter((l) => l.stage === stage.id);
                  const stageDoneCount = items.filter((l) => completedLessons.includes(l.id)).length;
                  return (
                    <div key={stage.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11.5px] font-medium text-[#929AA8]">{stage.title}</p>
                        <span className="text-[10.5px] font-mono-num text-[#6E7786] tabular-nums">
                          {stageDoneCount}/{items.length}
                        </span>
                      </div>
                      <div className="divide-y divide-white/[0.05] border-y border-white/[0.06]">
                        {items.map((lesson) => {
                          const isDone = completedLessons.includes(lesson.id);
                          const isActive = lesson.id === activeLesson.id;
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => loadLesson(lesson, true)}
                              className={`w-full text-left py-2.5 px-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isActive ? 'bg-[#1D72F3]/12 text-[#F2F0EC]' : 'hover:bg-white/[0.03] text-[#B8C0CD]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[10.5px] font-mono-num shrink-0 border ${
                                    isDone
                                      ? 'border-[#CBB47E]/60 text-[#CBB47E]'
                                      : isActive
                                      ? 'border-[#4092FF] text-[#6BB0FF]'
                                      : 'border-white/15 text-[#6E7786]'
                                  }`}
                                >
                                  {isDone ? <Check className="w-3 h-3" /> : lesson.order}
                                </span>
                                <span className="text-[13px] truncate">{lesson.title}</span>
                              </div>
                              <span className="text-[11px] text-[#6E7786] shrink-0 whitespace-nowrap">
                                {lesson.durationLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Analyze Panel */}
          {mode === 'analyze' && (
            <>
              <div className="space-y-2.5 pb-4 border-b border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold text-[#F2F0EC]">Nạp ván đấu hoặc FEN</h2>
                  {games.length > 0 && (
                    <select
                      aria-label="Chọn ván từ lịch sử"
                      defaultValue=""
                      onChange={(e) => {
                        const found = games.find((g) => g.id === e.target.value);
                        if (found?.pgn) {
                          setAnalyzeInput(found.pgn);
                          loadPgnOrFen(found.pgn);
                        }
                      }}
                      className="bg-[#0A0E16] border border-white/[0.1] rounded-[6px] px-2 py-1 text-[11.5px] text-[#B8C0CD] max-w-[180px] focus:outline-none cursor-pointer"
                    >
                      <option value="">Chọn từ lịch sử...</option>
                      {games.slice(0, 12).map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.whiteName} vs {g.blackName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={analyzeInput}
                    onChange={(e) => setAnalyzeInput(e.target.value)}
                    placeholder="Dán PGN (ví dụ: 1. e4 e5 2. Nf3 Nc6...) hoặc chuỗi FEN"
                    className="flex-1 min-w-0 bg-[#0A0E16] border border-white/[0.1] focus:border-[#4092FF] rounded-[6px] px-3 py-2 text-[12.5px] font-mono-num text-[#E6E4DF] placeholder:text-[#5F6878] focus:outline-none resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => loadPgnOrFen(analyzeInput)}
                    className="ch-btn-ghost rounded-[6px] px-3 py-2 text-[12.5px] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Tải cờ
                  </button>
                </div>

                {analyzeInputError && (
                  <p className="text-[12px] text-[#F06A6A]">{analyzeInputError}</p>
                )}

                {analyzeBestMove && (
                  <p className="text-[12px] text-[#8E97A6]">
                    Stockfish gợi ý: <span className="font-mono-num text-[#34D399] font-medium">{analyzeBestMove.san}</span>
                  </p>
                )}
              </div>

              <TrungChatPanel
                messages={analyzeMessages}
                isCoachThinking={isCoachThinking}
                chatError={chatError}
                quickPrompts={ANALYZE_QUICK_PROMPTS}
                voiceState={voice}
                onSendMessage={handleSendAnalyzeChat}
                onShowArrows={(arrows) => setActiveArrows(arrows)}
                onDismissError={() => setChatError(null)}
                placeholder="Hỏi anh Trung về nước đi đang xem..."
              />
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
