import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  Copy,
  Download,
  Flag,
  Handshake,
  Info,
  Lightbulb,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Square,
  Undo2,
  Volume2,
  VolumeX,
  Cpu,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useCharacterVoice } from '../hooks/useCharacterVoice';
import { sharedStockfish } from '../engine/stockfishEngine';
import {
  loadActiveAiDraft,
  saveActiveAiDraft,
} from '../services/localStore';
import type {
  EngineInfo,
  PieceColor,
  PieceType,
  SavedGame,
  TerminationReason,
} from '../types/chess';
import {
  formatAiOpponentLabel,
  getActiveAiCharacters,
  getAiCharacterById,
  getAiCharacterDaysRemaining,
  pickChaoticMoveUci,
  pickCharacterFinishLine,
  pickCharacterLine,
  pickCharacterMoveLine,
  pickCharacterPlayerMoveLine,
  resolveAiOpponent,
  type AICharacterLine,
} from '../utils/aiCharacters';
import {
  AI_LEVELS,
  BOARD_THEMES,
  EXTREME_TOOLTIP_VI,
  TIME_CONTROLS,
} from '../utils/constants';
import { evaluateChessGameStatus, uciToSan } from '../utils/chessRules';
import { formatScore, getMaterialBalance } from '../utils/analysis';
import { formatClock, playChessSound, preloadChessSounds } from '../utils/sound';
import { AiCharacterAvatar } from '../components/AiCharacterAvatar';
import { Chessboard, type BoardArrow } from '../components/Chessboard';
import { GameResultModal } from '../components/GameResultModal';

const PIECE_UNICODE: Record<PieceType, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  k: '♚',
};

export const PlayAIPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { firebaseUser, profile, settings, recordCompletedGame, showToast } = useApp();

  const initialLevelParam = Number(searchParams.get('level') ?? 6);
  const clampedInitialLevel =
    Number.isFinite(initialLevelParam) && initialLevelParam >= 1 && initialLevelParam <= 16
      ? initialLevelParam
      : 6;
  const initialCharacterParam = searchParams.get('character');
  const initialCharacterId = getAiCharacterById(initialCharacterParam)?.id ?? null;

  // Setup configuration
  const [phase, setPhase] = useState<'setup' | 'playing'>('setup');
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(initialCharacterId);
  const [selectedLevel, setSelectedLevel] = useState(clampedInitialLevel);
  const [colorChoice, setColorChoice] = useState<'w' | 'b' | 'random'>('w');
  const [timeControlId, setTimeControlId] = useState('10+0');
  const [customMinutes, setCustomMinutes] = useState(5);
  const [customIncrement, setCustomIncrement] = useState(3);
  const [hintsEnabled, setHintsEnabled] = useState(true);
  const [undoEnabled, setUndoEnabled] = useState(true);
  const [showExtremeTip, setShowExtremeTip] = useState(false);

  // Active game state
  const chessRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState(() => chessRef.current.fen());
  const [userColor, setUserColor] = useState<PieceColor>('w');
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [sanHistory, setSanHistory] = useState<string[]>([]);
  const [engineThinking, setEngineThinking] = useState(false);
  const [engineInfo, setEngineInfo] = useState<EngineInfo | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [characterLine, setCharacterLine] = useState<AICharacterLine | null>(null);
  const [hintMove, setHintMove] = useState<{ uci: string; san: string } | null>(null);
  const [completedGame, setCompletedGame] = useState<SavedGame | null>(null);
  const [confirmResignOpen, setConfirmResignOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const {
    voiceEnabled,
    isPlaying: isCharacterSpeaking,
    playLine: playCharacterLine,
    stop: stopCharacterVoice,
    toggleVoice: toggleCharacterVoice,
  } = useCharacterVoice(settings.soundEnabled);

  // Clocks
  const [whiteTimeMs, setWhiteTimeMs] = useState(600000);
  const [blackTimeMs, setBlackTimeMs] = useState(600000);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const activeRunIdRef = useRef(0);
  const gameFinishedRef = useRef(false);
  const draftRestoredRef = useRef(false);
  const autoStartedRef = useRef(false);
  const lastMoveByAiRef = useRef(false);
  const delayTimerRef = useRef<number | null>(null);
  const lastCharacterAudioRef = useRef<string | null>(null);
  const userMoveVoicedRef = useRef(false);

  useEffect(() => {
    if (settings.soundEnabled) {
      void preloadChessSounds();
    }
  }, [settings.soundEnabled]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const activeCharacters = useMemo(() => getActiveAiCharacters(nowMs), [nowMs]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (selectedCharacterId && !activeCharacters.some((c) => c.id === selectedCharacterId)) {
      setSelectedCharacterId(null);
    }
  }, [activeCharacters, selectedCharacterId]);

  const resolvedOpponent = useMemo(
    () => resolveAiOpponent(selectedCharacterId, selectedLevel, AI_LEVELS, nowMs),
    [selectedCharacterId, selectedLevel, nowMs],
  );
  const selectedCharacter = resolvedOpponent.character;
  const selectedDiff = resolvedOpponent.difficulty;

  const activeTimeControl = useMemo(() => {
    if (timeControlId === 'custom') {
      return {
        id: 'custom',
        label: `${customMinutes}+${customIncrement}`,
        category: 'custom' as const,
        initialSeconds: Math.max(30, customMinutes * 60),
        incrementSeconds: Math.max(0, customIncrement),
      };
    }
    return TIME_CONTROLS.find((t) => t.id === timeControlId) ?? TIME_CONTROLS[7];
  }, [timeControlId, customMinutes, customIncrement]);

  const savedDraft = useMemo(() => loadActiveAiDraft(), [phase]);

  const finishGame = useCallback(
    async (winner: 'w' | 'b' | 'draw', reason: TerminationReason) => {
      if (gameFinishedRef.current) return;
      gameFinishedRef.current = true;
      if (delayTimerRef.current !== null) {
        window.clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
      sharedStockfish.stop();
      setEngineThinking(false);
      saveActiveAiDraft(null);
      playChessSound('gameover', settings.soundEnabled);

      const chess = chessRef.current;
      if (selectedCharacter) {
        const trigger =
          winner === 'draw' ? 'draw' : winner === userColor ? 'playerWins' : 'characterWins';
        const line = pickCharacterFinishLine(
          selectedCharacter,
          trigger,
          { isCheckmate: reason === 'checkmate', opponentColor: userColor },
          { avoidAudioPath: lastCharacterAudioRef.current },
        );
        if (line.audioPublicPath) lastCharacterAudioRef.current = line.audioPublicPath;
        setCharacterLine(line);
        playCharacterLine(line);
      }

      const result: SavedGame['result'] =
        winner === 'draw' ? 'draw' : winner === 'w' ? 'white_win' : 'black_win';
      const userLabel = profile?.displayName ?? 'Khách';
      const aiLabel = resolvedOpponent.opponentLabel;
      const aiPlayerId = resolvedOpponent.opponentId;

      const game: SavedGame = {
        id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId: firebaseUser?.uid ?? 'guest',
        mode: 'ai',
        ranked: false,
        category: activeTimeControl.category,
        timeControlLabel: activeTimeControl.label,
        initialSeconds: activeTimeControl.initialSeconds,
        incrementSeconds: activeTimeControl.incrementSeconds,
        whiteId: userColor === 'w' ? (firebaseUser?.uid ?? 'guest') : aiPlayerId,
        whiteName: userColor === 'w' ? userLabel : aiLabel,
        blackId: userColor === 'b' ? (firebaseUser?.uid ?? 'guest') : aiPlayerId,
        blackName: userColor === 'b' ? userLabel : aiLabel,
        userColor,
        aiLevel: selectedDiff.level,
        aiLabel,
        result,
        terminationReason: reason,
        initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        finalFen: chess.fen(),
        pgn: chess.pgn(),
        moves: [],
        moveCount: Math.ceil(chess.history().length / 2),
        durationSeconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
        hasAnalysis: false,
        createdAt: Date.now(),
      };

      setCompletedGame(game);
      await recordCompletedGame(game);
    },
    [
      activeTimeControl,
      firebaseUser?.uid,
      playCharacterLine,
      profile?.displayName,
      recordCompletedGame,
      resolvedOpponent,
      selectedCharacter,
      selectedDiff.level,
      settings.soundEnabled,
      startedAt,
      userColor,
    ],
  );

  const triggerEngineMove = useCallback(
    async (runId: number) => {
      const chess = chessRef.current;
      if (gameFinishedRef.current || chess.isGameOver()) return;

      setEngineThinking(true);
      setEngineError(null);
      const thinkStart = performance.now();

      try {
        let chosenUci: string | null = null;
        if (selectedCharacter && selectedCharacter.elo <= 10) {
          chosenUci = pickChaoticMoveUci(chess.moves({ verbose: true }));
        } else {
          const res = await sharedStockfish.pickAiMove({
            fen: chess.fen(),
            sideToMove: chess.turn(),
            difficulty: selectedDiff,
            onInfo: (info) => {
              if (activeRunIdRef.current === runId) {
                setEngineInfo(info);
              }
            },
          });
          chosenUci = res.bestMove || null;
        }

        if (activeRunIdRef.current !== runId || gameFinishedRef.current) return;

        if (!chosenUci || chosenUci.length < 4) {
          setEngineThinking(false);
          return;
        }

        // Human-paced minimum thinking time so the AI never slams moves instantaneously
        const baseMinMs =
          selectedCharacter && selectedCharacter.elo <= 10
            ? 550
            : selectedDiff.level <= 5
            ? 1050
            : selectedDiff.level <= 11
            ? 1250
            : selectedDiff.level <= 15
            ? 1400
            : 1500;
        const targetThinkMs = baseMinMs + Math.floor(Math.random() * 480);
        const elapsedMs = performance.now() - thinkStart;
        const waitMs = Math.max(0, targetThinkMs - elapsedMs);

        if (waitMs > 0) {
          await new Promise<void>((resolve) => {
            delayTimerRef.current = window.setTimeout(() => {
              delayTimerRef.current = null;
              resolve();
            }, waitMs);
          });
        }

        if (activeRunIdRef.current !== runId || gameFinishedRef.current) return;

        const from = chosenUci.slice(0, 2);
        const to = chosenUci.slice(2, 4);
        const promotion = chosenUci.length > 4 ? (chosenUci[4] as PieceType) : undefined;
        const move = chess.move({ from, to, promotion });
        if (!move) {
          setEngineError('Nước đi từ engine không hợp lệ. Vui lòng thử lại.');
          setEngineThinking(false);
          return;
        }

        // Apply increment for engine side
        if (activeTimeControl.initialSeconds > 0) {
          const incMs = activeTimeControl.incrementSeconds * 1000;
          if (move.color === 'w') setWhiteTimeMs((t) => t + incMs);
          else setBlackTimeMs((t) => t + incMs);
        }

        lastMoveByAiRef.current = true;
        setFen(chess.fen());
        setLastMove({ from: move.from, to: move.to });
        setSanHistory(chess.history());
        setHintMove(null);

        if (chess.inCheck()) playChessSound('check', settings.soundEnabled);
        else if (move.flags.includes('k') || move.flags.includes('q')) playChessSound('castle', settings.soundEnabled);
        else if (move.captured) playChessSound('capture', settings.soundEnabled);
        else playChessSound('move', settings.soundEnabled);

        const status = evaluateChessGameStatus(chess);
        if (status.ended && status.winner && status.reason) {
          await finishGame(status.winner, status.reason);
        } else {
          if (selectedCharacter) {
            const hadUserVoice = userMoveVoicedRef.current;
            userMoveVoicedRef.current = false;
            const inCheck = chess.inCheck();
            const kingSq = inCheck ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : undefined;
            const isDoubleCheck = Boolean(
              inCheck && kingSq && chess.attackers(kingSq, move.color).length >= 2,
            );
            const line = pickCharacterMoveLine(
              selectedCharacter,
              {
                piece: move.piece,
                captured: Boolean(move.captured),
                inCheck,
                isDoubleCheck,
                moveCount: chess.history().length,
                hadUserVoice,
              },
              { avoidAudioPath: lastCharacterAudioRef.current },
            );
            if (line) {
              setCharacterLine(line);
              if (line.audioPublicPath) {
                lastCharacterAudioRef.current = line.audioPublicPath;
                playCharacterLine(line);
              }
            }
          }
          saveActiveAiDraft({
            fen: chess.fen(),
            pgn: chess.pgn(),
            userColor,
            aiLevel: selectedDiff.level,
            characterId: selectedCharacter?.id ?? null,
            timeControlId,
            whiteTimeMs,
            blackTimeMs,
            hintsEnabled,
            undoEnabled,
            startedAt,
          });
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'SEARCH_CANCELLED') return;
        setEngineError('Không thể tải bộ máy cờ vua. Vui lòng thử lại.');
      } finally {
        if (activeRunIdRef.current === runId) {
          setEngineThinking(false);
        }
      }
    },
    [
      activeTimeControl,
      blackTimeMs,
      finishGame,
      hintsEnabled,
      playCharacterLine,
      selectedCharacter,
      selectedDiff,
      settings.soundEnabled,
      startedAt,
      timeControlId,
      undoEnabled,
      userColor,
      whiteTimeMs,
    ],
  );

  // Stop any running engine calculation on unmount
  useEffect(() => {
    return () => {
      activeRunIdRef.current++;
      if (delayTimerRef.current !== null) {
        window.clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
      sharedStockfish.stop();
    };
  }, []);

  // Clock countdown loop
  useEffect(() => {
    if (phase !== 'playing' || gameFinishedRef.current || activeTimeControl.initialSeconds <= 0) return;
    const interval = window.setInterval(() => {
      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setWhiteTimeMs((prev) => {
          const next = Math.max(0, prev - 200);
          if (next === 0) finishGame('b', 'timeout');
          return next;
        });
      } else {
        setBlackTimeMs((prev) => {
          const next = Math.max(0, prev - 200);
          if (next === 0) finishGame('w', 'timeout');
          return next;
        });
      }
    }, 200);
    return () => window.clearInterval(interval);
  }, [phase, activeTimeControl.initialSeconds, finishGame]);

  const startNewGame = (overrideColor?: PieceColor) => {
    activeRunIdRef.current++;
    const runId = activeRunIdRef.current;
    sharedStockfish.newGame();

    const chosenColor: PieceColor =
      overrideColor ??
      (colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice);

    chessRef.current = new Chess();
    gameFinishedRef.current = false;
    setFen(chessRef.current.fen());
    setUserColor(chosenColor);
    setOrientation(chosenColor);
    setLastMove(null);
    setSanHistory([]);
    setHintMove(null);
    setEngineInfo(null);
    setEngineError(null);
    setCompletedGame(null);
    const initMs = activeTimeControl.initialSeconds * 1000;
    setWhiteTimeMs(initMs);
    setBlackTimeMs(initMs);
    const now = Date.now();
    setStartedAt(now);
    userMoveVoicedRef.current = false;
    lastCharacterAudioRef.current = null;
    if (selectedCharacter) {
      const openingLine = pickCharacterLine(selectedCharacter, 'start');
      if (openingLine.audioPublicPath) {
        lastCharacterAudioRef.current = openingLine.audioPublicPath;
      }
      setCharacterLine(openingLine);
      playCharacterLine(openingLine);
    } else {
      setCharacterLine(null);
      stopCharacterVoice();
    }
    setPhase('playing');
    saveActiveAiDraft({
      fen: chessRef.current.fen(),
      pgn: '',
      userColor: chosenColor,
      aiLevel: selectedDiff.level,
      characterId: selectedCharacter?.id ?? null,
      timeControlId,
      whiteTimeMs: initMs,
      blackTimeMs: initMs,
      hintsEnabled,
      undoEnabled,
      startedAt: now,
    });

    if (chosenColor === 'b') {
      delayTimerRef.current = window.setTimeout(() => {
        delayTimerRef.current = null;
        triggerEngineMove(runId);
      }, 450);
    }
  };

  useEffect(() => {
    if (searchParams.get('autostart') === '1' && !autoStartedRef.current && phase === 'setup') {
      autoStartedRef.current = true;
      startNewGame();
    }
  }, [phase, searchParams]);

  const resumeDraft = () => {
    if (!savedDraft || draftRestoredRef.current) return;
    draftRestoredRef.current = true;
    const c = new Chess();
    if (savedDraft.pgn) c.loadPgn(savedDraft.pgn);
    else c.load(savedDraft.fen);
    chessRef.current = c;
    const draftChar = getAiCharacterById(savedDraft.characterId);
    setSelectedCharacterId(draftChar?.id ?? null);
    setSelectedLevel(savedDraft.aiLevel);
    setTimeControlId(savedDraft.timeControlId);
    setUserColor(savedDraft.userColor);
    setOrientation(savedDraft.userColor);
    setWhiteTimeMs(savedDraft.whiteTimeMs);
    setBlackTimeMs(savedDraft.blackTimeMs);
    setHintsEnabled(savedDraft.hintsEnabled);
    setUndoEnabled(savedDraft.undoEnabled);
    setStartedAt(savedDraft.startedAt);
    setFen(c.fen());
    setSanHistory(c.history());
    userMoveVoicedRef.current = false;
    lastCharacterAudioRef.current = null;
    setCharacterLine(draftChar ? pickCharacterLine(draftChar, 'start', 0) : null);
    const hist = c.history({ verbose: true });
    const last = hist[hist.length - 1];
    setLastMove(last ? { from: last.from, to: last.to } : null);
    gameFinishedRef.current = false;
    setPhase('playing');
    if (c.turn() !== savedDraft.userColor && !c.isGameOver()) {
      const runId = ++activeRunIdRef.current;
      setTimeout(() => triggerEngineMove(runId), 250);
    }
  };

  const handleUserMove = ({ from, to, promotion }: { from: string; to: string; promotion?: PieceType }) => {
    if (phase !== 'playing' || gameFinishedRef.current || engineThinking) return false;
    const chess = chessRef.current;
    if (chess.turn() !== userColor) return false;

    try {
      const move = chess.move({ from, to, promotion });
      if (!move) return false;

      if (activeTimeControl.initialSeconds > 0) {
        const incMs = activeTimeControl.incrementSeconds * 1000;
        if (move.color === 'w') setWhiteTimeMs((t) => t + incMs);
        else setBlackTimeMs((t) => t + incMs);
      }

      lastMoveByAiRef.current = false;
      setFen(chess.fen());
      setLastMove({ from: move.from, to: move.to });
      setSanHistory(chess.history());
      setHintMove(null);

      if (chess.inCheck()) playChessSound('check', settings.soundEnabled);
      else if (move.flags.includes('k') || move.flags.includes('q')) playChessSound('castle', settings.soundEnabled);
      else if (move.captured) playChessSound('capture', settings.soundEnabled);
      else playChessSound('move', settings.soundEnabled);

      const status = evaluateChessGameStatus(chess);
      if (status.ended && status.winner && status.reason) {
        finishGame(status.winner, status.reason);
        return true;
      }

      userMoveVoicedRef.current = false;
      if (selectedCharacter) {
        const isBongcloud =
          move.piece === 'k' &&
          !move.flags.includes('k') &&
          !move.flags.includes('q') &&
          chess.history().length <= 12 &&
          ['e2', 'e7', 'd2', 'd7', 'f2', 'f7'].includes(move.to);
        const line = pickCharacterPlayerMoveLine(
          selectedCharacter,
          {
            captured: Boolean(move.captured),
            inCheck: chess.inCheck(),
            isBongcloud,
          },
          { avoidAudioPath: lastCharacterAudioRef.current },
        );
        if (line) {
          setCharacterLine(line);
          if (line.audioPublicPath) {
            lastCharacterAudioRef.current = line.audioPublicPath;
            userMoveVoicedRef.current = true;
            playCharacterLine(line);
          }
        }
      }

      const runId = ++activeRunIdRef.current;
      triggerEngineMove(runId);
      return true;
    } catch {
      return false;
    }
  };

  const handleUndo = () => {
    if (!undoEnabled || gameFinishedRef.current) return;
    activeRunIdRef.current++;
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    sharedStockfish.stop();
    setEngineThinking(false);
    const chess = chessRef.current;
    if (chess.turn() === userColor && chess.history().length >= 2) {
      chess.undo();
      chess.undo();
    } else if (chess.history().length >= 1) {
      chess.undo();
    }
    setFen(chess.fen());
    setSanHistory(chess.history());
    const hist = chess.history({ verbose: true });
    const last = hist[hist.length - 1];
    setLastMove(last ? { from: last.from, to: last.to } : null);
    setHintMove(null);
  };

  const handleRequestHint = async () => {
    if (!hintsEnabled || engineThinking || gameFinishedRef.current) return;
    const chess = chessRef.current;
    if (chess.turn() !== userColor) return;
    try {
      const res = await sharedStockfish.searchPosition({
        fen: chess.fen(),
        sideToMove: chess.turn(),
        depth: 10,
        moveTimeMs: 700,
        multiPv: 1,
      });
      if (res.bestMove) {
        setHintMove({ uci: res.bestMove, san: uciToSan(chess.fen(), res.bestMove) });
        showToast(`Gợi ý từ Stockfish: ${uciToSan(chess.fen(), res.bestMove)}`, 'info');
      }
    } catch {
      // ignore cancel
    }
  };

  const handleCopyFen = () => {
    navigator.clipboard?.writeText(fen);
    showToast('Đã sao chép FEN.', 'success');
  };

  const handleExportPgn = () => {
    const pgn = chessRef.current.pgn() || '';
    const blob = new Blob([pgn], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedCharacter
      ? `chesshard-${selectedCharacter.id}.pgn`
      : `chesshard-ai-lv${selectedDiff.level}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const gameStatus = useMemo(() => evaluateChessGameStatus(chessRef.current), [fen]);
  const material = useMemo(() => getMaterialBalance(fen), [fen]);
  const arrows: BoardArrow[] = hintMove
    ? [{ from: hintMove.uci.slice(0, 2), to: hintMove.uci.slice(2, 4), color: '#168BFF' }]
    : [];

  const getClockClasses = (ms: number, active: boolean) => {
    if (activeTimeControl.initialSeconds <= 0) {
      return 'bg-[#0A0E16] border-white/[0.08] text-[#7D8696]';
    }
    if (ms < 10000) return 'bg-[#211013] border-[#D67878]/60 text-[#EBA3A3]';
    if (ms < 30000) return 'bg-[#1E1910] border-[#CBB47E]/60 text-[#E4D1A1]';
    if (active) return 'bg-[#101A2C] border-[#4092FF]/70 text-[#F2F0EC]';
    return 'bg-[#0A0E16] border-white/[0.08] text-[#7D8696]';
  };

  const topColor: PieceColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation;
  const topIsUser = topColor === userColor;
  const bottomIsUser = bottomColor === userColor;
  const turn = chessRef.current.turn();

  // SETUP SCREEN
  if (phase === 'setup') {
    return (
      <div className="max-w-5xl space-y-5 lg:space-y-4">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="space-y-0.5">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#6E7786]">
              Stockfish 19 · WebAssembly UCI
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F2F0EC] leading-[1.1]">
              Đấu với <span className="text-[#DDE9FA]">Stockfish</span>
            </h1>
            <p className="text-[12.5px] text-[#848E9E] max-w-xl">
              Chọn nhân vật đối thủ hoặc 16 cấp độ Stockfish từ cơ bản đến 4000+, vận hành trực tiếp trong trình duyệt qua Web Worker.
            </p>
          </div>
          {savedDraft && (
            <button
              type="button"
              onClick={resumeDraft}
              className="ch-btn-ghost rounded-[6px] px-5 py-2.5 text-[13px] font-medium border-[#4092FF]/50 text-[#6BB0FF] whitespace-nowrap min-h-[42px]"
            >
              Tiếp tục ván dở
            </button>
          )}
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left column: Characters + Difficulty Selector (16 Levels) */}
          <div className="lg:col-span-7 space-y-5">
            {/* Character Roster */}
            <section className="space-y-3" aria-labelledby="ai-characters-heading">
              <div className="flex items-end justify-between gap-2 pb-2 border-b border-white/[0.08]">
                <h2 id="ai-characters-heading" className="font-display text-xl font-semibold text-[#F2F0EC]">
                  Nhân vật
                </h2>
                <span className="text-[11px] uppercase tracking-[0.16em] text-[#6E7786]">
                  Đối thủ đặc biệt
                </span>
              </div>

              <div className={`grid gap-3 ${activeCharacters.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                {activeCharacters.map((char, idx) => {
                  const active = selectedCharacterId === char.id;
                  const daysLeft = getAiCharacterDaysRemaining(char, nowMs);
                  const isWideOddCard =
                    activeCharacters.length > 1 &&
                    activeCharacters.length % 2 === 1 &&
                    idx === activeCharacters.length - 1;
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => setSelectedCharacterId(char.id)}
                      aria-pressed={active}
                      className={`p-3.5 sm:p-4 rounded-[8px] border text-left transition-colors flex items-center gap-3.5 sm:gap-4 min-h-[84px] ${
                        isWideOddCard ? 'sm:col-span-2' : ''
                      } ${
                        active
                          ? 'bg-[#101A2C] border-[#4092FF]'
                          : 'bg-[#0A0E16] border-white/[0.08] hover:border-white/[0.22]'
                      }`}
                    >
                      <AiCharacterAvatar character={char} size={58} rounded="full" active={active} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-display text-[17px] font-semibold text-[#F2F0EC] leading-tight truncate">
                          {char.name}
                        </p>
                        <p className="text-[12px] text-[#8E97A6] truncate">
                          <span className="font-mono-num text-[#6BB0FF]">ELO {char.elo}</span>
                          {daysLeft !== null ? (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-[#CBB47E] tabular-nums">Còn {daysLeft} ngày</span>
                            </>
                          ) : (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{char.titleVi}</span>
                            </>
                          )}
                        </p>
                        {(activeCharacters.length === 1 || isWideOddCard) && (
                          <p className="text-[12.5px] text-[#7D8696] leading-snug line-clamp-1">
                            {char.descriptionVi}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Stockfish 16 Levels */}
            <section className="space-y-4" aria-labelledby="ai-levels-heading">
              <div className="flex items-end justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <h2 id="ai-levels-heading" className="font-display text-2xl font-semibold text-[#F2F0EC]">
                  Chọn cấp độ
                </h2>
                <span className="text-[11px] uppercase tracking-[0.16em] text-[#6E7786]">
                  Thang thử thách nội bộ
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AI_LEVELS.map((lvl) => {
                  const active = !selectedCharacter && selectedLevel === lvl.level;
                  return (
                    <button
                      key={lvl.level}
                      type="button"
                      onClick={() => {
                        setSelectedCharacterId(null);
                        setSelectedLevel(lvl.level);
                      }}
                      aria-pressed={active}
                      className={`p-2.5 sm:p-3 rounded-[6px] border text-left transition-colors min-h-[60px] ${
                        lvl.isExtreme
                          ? active
                            ? 'bg-[#111722] border-[#CBB47E]'
                            : 'bg-[#0A0E16] border-[#CBB47E]/40 hover:border-[#CBB47E]/75'
                          : active
                          ? 'bg-[#101A2C] border-[#4092FF]'
                          : 'bg-[#0A0E16] border-white/[0.07] hover:border-white/[0.2]'
                      }`}
                    >
                      <p
                        className={`text-[10.5px] uppercase tracking-[0.14em] ${
                          lvl.isExtreme ? 'text-[#CBB47E]' : 'text-[#6E7786]'
                        }`}
                      >
                        Cấp {lvl.level}
                      </p>
                      <p className="font-display text-xl font-semibold leading-tight mt-0.5 tabular-nums text-[#F2F0EC]">
                        {lvl.estimatedLabel}
                      </p>
                      <p
                        className={`text-[11px] truncate mt-0.5 ${
                          lvl.isExtreme ? 'text-[#CBB47E]/90' : 'text-[#7D8696]'
                        }`}
                      >
                        {lvl.isExtreme ? 'EXTREME' : lvl.labelVi}
                      </p>
                    </button>
                  );
                })}
              </div>

              {!selectedCharacter && selectedDiff.isExtreme && (
                <div className="rounded-[6px] bg-[#0A0E16] border border-[#CBB47E]/35 p-5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.2em] text-[#CBB47E]">
                        ChessHard Extreme
                      </p>
                      <p className="font-display text-xl font-semibold text-[#F2F0EC] mt-0.5">
                        4000+ · Stockfish mở khóa toàn sức
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Thông tin cấp độ 4000+"
                      onClick={() => setShowExtremeTip((v) => !v)}
                      className="p-1.5 text-[#CBB47E] hover:text-[#F2F0EC] transition-colors"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[12.5px] text-[#8E97A6] leading-relaxed">
                    {showExtremeTip
                      ? EXTREME_TOOLTIP_VI
                      : 'Không giới hạn Skill Level và UCI_Elo. Nhấn biểu tượng thông tin để xem giải thích chi tiết.'}
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Match Options */}
          <div className="lg:col-span-5 bg-[#0A0E16] border border-white/[0.08] rounded-[8px] p-5 space-y-3.5">
            <h2 className="font-display text-xl font-semibold text-[#F2F0EC] pb-2.5 border-b border-white/[0.08]">
              Thiết lập ván đấu
            </h2>

            {selectedCharacter && (
              <div className="flex items-start gap-3 pb-3 border-b border-white/[0.08]">
                <AiCharacterAvatar character={selectedCharacter} size={46} rounded="full" active />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <p className="font-display text-[16px] font-semibold text-[#F2F0EC]">
                      {selectedCharacter.name}
                    </p>
                    <span className="text-[12px] font-mono-num text-[#6BB0FF]">
                      ELO {selectedCharacter.elo}
                    </span>
                    {(() => {
                      const daysLeft = getAiCharacterDaysRemaining(selectedCharacter, nowMs);
                      return daysLeft !== null ? (
                        <span className="text-[11.5px] text-[#CBB47E] tabular-nums">
                          · Còn {daysLeft} ngày
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <p className="text-[12px] text-[#8E97A6] leading-snug line-clamp-2">
                    {selectedCharacter.descriptionVi}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696]">
                Chọn màu quân
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'w', label: 'Trắng' },
                  { id: 'random', label: 'Ngẫu nhiên' },
                  { id: 'b', label: 'Đen' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColorChoice(c.id as 'w' | 'b' | 'random')}
                    className={`py-2.5 rounded-[6px] text-[13px] font-medium border min-h-[42px] transition-colors ${
                      colorChoice === c.id
                        ? 'bg-[#101A2C] border-[#4092FF] text-[#F2F0EC]'
                        : 'bg-transparent border-white/[0.08] text-[#848E9E] hover:text-[#F2F0EC]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="ai-time-control"
                className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696]"
              >
                Kiểm soát thời gian
              </label>
              <select
                id="ai-time-control"
                value={timeControlId}
                onChange={(e) => setTimeControlId(e.target.value)}
                className="ch-input-minimal w-full py-2.5 text-[14px] min-h-[44px] bg-[#0A0E16]"
              >
                {TIME_CONTROLS.map((tc) => (
                  <option key={tc.id} value={tc.id} className="bg-[#0A0E16]">
                    {tc.label} ({tc.category === 'unlimited' ? 'Tự do' : tc.category.toUpperCase()})
                  </option>
                ))}
                <option value="custom" className="bg-[#0A0E16]">
                  Tùy chỉnh…
                </option>
              </select>
              {timeControlId === 'custom' && (
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="text-[11px] text-[#7D8696]">Phút</label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={customMinutes}
                      onChange={(e) => setCustomMinutes(Number(e.target.value))}
                      className="ch-input-minimal w-full py-2 text-[14px]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#7D8696]">Cộng giây</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={customIncrement}
                      onChange={(e) => setCustomIncrement(Number(e.target.value))}
                      className="ch-input-minimal w-full py-2 text-[14px]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06] text-[13px]">
              <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
                <span className="text-[#A4ACB9]">Cho phép gợi ý nước đi</span>
                <input
                  type="checkbox"
                  checked={hintsEnabled}
                  onChange={(e) => setHintsEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#1D72F3]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
                <span className="text-[#A4ACB9]">Cho phép đi lại (Undo)</span>
                <input
                  type="checkbox"
                  checked={undoEnabled}
                  onChange={(e) => setUndoEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#1D72F3]"
                />
              </label>
            </div>

            <div className="text-[11.5px] text-[#6E7786]">
              Bàn cờ hiện tại:{' '}
              <span className="text-[#D8DCE3]">{BOARD_THEMES[settings.boardTheme].nameVi}</span>
            </div>

            <button
              type="button"
              onClick={() => startNewGame()}
              className="ch-btn-primary w-full rounded-[6px] py-2.5 text-[13.5px] font-semibold tracking-[0.02em] min-h-[44px]"
            >
              {selectedCharacter
                ? `Bắt đầu · ${selectedCharacter.name} (${selectedCharacter.elo})`
                : `Bắt đầu · Cấp ${selectedDiff.level} (${selectedDiff.estimatedLabel})`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE PLAYING VIEW
  const renderPlayerBar = (color: PieceColor, isUser: boolean) => {
    const ms = color === 'w' ? whiteTimeMs : blackTimeMs;
    const isActive = turn === color && !completedGame;
    const captured = color === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = color === 'w' ? material.delta : -material.delta;

    return (
      <div className="ch-board-fit flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-3">
          {isUser ? (
            <div className="w-9 h-9 rounded-[6px] bg-[#0A0E16] border border-white/[0.09] flex items-center justify-center shrink-0">
              <span className="font-display text-base font-semibold text-[#F2F0EC]">
                {(profile?.displayName?.[0] ?? 'B').toUpperCase()}
              </span>
            </div>
          ) : selectedCharacter ? (
            <AiCharacterAvatar character={selectedCharacter} size={40} rounded="full" active={engineThinking} />
          ) : (
            <div className="w-9 h-9 rounded-[6px] bg-[#0A0E16] border border-white/[0.09] flex items-center justify-center shrink-0">
              <Cpu className={`w-4 h-4 ${selectedDiff.isExtreme ? 'text-[#CBB47E]' : 'text-[#6BB0FF]'}`} strokeWidth={1.6} />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-[#F2F0EC] truncate">
              {isUser
                ? profile?.displayName ?? 'Bạn'
                : formatAiOpponentLabel(selectedCharacter, selectedDiff)}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-[#7D8696] h-4">
              <span className="tracking-tight text-sm leading-none">
                {captured.slice(0, 8).map((p) => PIECE_UNICODE[p]).join('')}
              </span>
              {adv > 0 && <span className="text-[#6BB0FF] font-medium tabular-nums">+{adv}</span>}
              {!isUser && engineThinking && (
                <span className="inline-flex items-center gap-1 text-[#6BB0FF] font-normal ml-1">
                  <span>Đang suy nghĩ</span>
                  <span className="inline-flex items-center gap-0.5 pt-0.5" aria-hidden="true">
                    <span className="ch-think-dot w-1 h-1 rounded-full bg-[#6BB0FF]" style={{ animationDelay: '0ms' }} />
                    <span className="ch-think-dot w-1 h-1 rounded-full bg-[#6BB0FF]" style={{ animationDelay: '180ms' }} />
                    <span className="ch-think-dot w-1 h-1 rounded-full bg-[#6BB0FF]" style={{ animationDelay: '360ms' }} />
                  </span>
                </span>
              )}
            </div>
            {!isUser && engineThinking && (
              <div className="relative h-[2px] w-36 mt-1.5 rounded-full bg-white/[0.08] overflow-hidden" aria-hidden="true">
                <div className="ch-think-bar absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#4092FF] to-transparent" />
              </div>
            )}
          </div>
        </div>
        <div
          className={`px-3.5 py-2 rounded-[6px] border font-mono-num text-base sm:text-lg font-medium shrink-0 min-w-[78px] text-center ${getClockClasses(
            ms,
            isActive,
          )}`}
        >
          {activeTimeControl.initialSeconds > 0 ? formatClock(ms) : '∞'}
        </div>
      </div>
    );
  };

  return (
    <div className={`${isFullscreen ? 'fixed inset-0 z-40 bg-[#06080D] p-4 overflow-y-auto' : ''}`}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Board + Clocks */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col items-center gap-3">
          {renderPlayerBar(topColor, topIsUser)}

          <Chessboard
            fen={fen}
            orientation={orientation}
            interactive={!completedGame && !engineThinking && turn === userColor}
            allowedColors={[userColor]}
            lastMove={lastMove}
            arrows={arrows}
            boardTheme={settings.boardTheme}
            pieceStyle={settings.pieceStyle}
            showCoordinates={settings.showCoordinates}
            showLegalMoves={settings.showLegalMoves}
            highlightLastMove={settings.highlightLastMove}
            autoQueen={settings.autoQueen}
            animationSpeed={settings.animationSpeed}
            moveDurationMs={
              settings.animationSpeed === 'none'
                ? 0
                : lastMoveByAiRef.current
                ? settings.animationSpeed === 'fast'
                  ? 300
                  : 520
                : settings.animationSpeed === 'fast'
                ? 190
                : 340
            }
            onMove={handleUserMove}
          />

          {renderPlayerBar(bottomColor, bottomIsUser)}

          {engineError && (
            <div className="w-full max-w-[600px] rounded-xl bg-[#210D10] border border-[#EF4444]/40 px-4 py-2.5 text-sm text-[#FCA5A5] flex items-center justify-between gap-3">
              <span>{engineError}</span>
              <button
                type="button"
                onClick={() => triggerEngineMove(++activeRunIdRef.current)}
                className="text-xs font-semibold underline shrink-0"
              >
                Thử lại
              </button>
            </div>
          )}
        </div>

        {/* Right: Move List + Controls */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4 w-full">
          <div className="bg-[#0A0E16] border border-white/[0.08] rounded-[8px] p-5 space-y-4">
            {selectedCharacter && characterLine && (
              <div className="flex items-start gap-3 pb-4 border-b border-white/[0.08]">
                <AiCharacterAvatar character={selectedCharacter} size={38} rounded="full" active={engineThinking || isCharacterSpeaking} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12px] text-[#7D8696] truncate">
                      <span className="font-medium text-[#F2F0EC]">{selectedCharacter.name}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-num">ELO {selectedCharacter.elo}</span>
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {characterLine.audioPublicPath && (
                        <button
                          type="button"
                          onClick={() =>
                            isCharacterSpeaking
                              ? stopCharacterVoice()
                              : playCharacterLine(characterLine, { force: true })
                          }
                          aria-label={isCharacterSpeaking ? 'Dừng lời thoại' : 'Nghe lại lời thoại'}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium text-[#6BB0FF] hover:text-[#98C8FF] transition-colors whitespace-nowrap"
                        >
                          {isCharacterSpeaking ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>Dừng</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 fill-current" />
                              <span>Nghe lại</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={toggleCharacterVoice}
                        aria-label={voiceEnabled ? 'Tắt giọng nhân vật' : 'Bật giọng nhân vật'}
                        title={voiceEnabled ? 'Tắt giọng nhân vật' : 'Bật giọng nhân vật'}
                        className="p-1.5 text-[#7D8696] hover:text-[#F2F0EC] transition-colors"
                      >
                        {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <p className="text-[13px] text-[#D8DCE3] leading-snug">“{characterLine.text}”</p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
              <div>
                <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#6E7786]">
                  Đánh giá trực tiếp
                </p>
                <p className="text-[14px] font-medium text-[#F2F0EC] font-mono-num mt-0.5">
                  {engineInfo ? `${formatScore(engineInfo.score)} · Độ sâu ${engineInfo.depth}` : 'Stockfish 19 sẵn sàng'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  aria-label="Xoay bàn cờ"
                  title="Xoay bàn cờ"
                  className="p-2 text-[#7D8696] hover:text-[#F2F0EC] min-h-[38px] min-w-[38px] flex items-center justify-center transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen((v) => !v)}
                  aria-label="Toàn màn hình"
                  title="Toàn màn hình"
                  className="p-2 text-[#7D8696] hover:text-[#F2F0EC] min-h-[38px] min-w-[38px] flex items-center justify-center transition-colors"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Move history */}
            <div className="h-56 overflow-y-auto ch-scroll border-b border-white/[0.08] pb-3">
              {sanHistory.length === 0 ? (
                <p className="text-[13px] text-[#6E7786] text-center py-10">
                  Chưa có nước đi. Chạm hoặc kéo quân để bắt đầu.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13.5px] font-mono-num">
                  {Array.from({ length: Math.ceil(sanHistory.length / 2) }).map((_, i) => (
                    <React.Fragment key={i}>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[#5C6574] w-6">{i + 1}.</span>
                        <span className="text-[#F2F0EC]">{sanHistory[i * 2]}</span>
                      </div>
                      <div className="text-[#B0B7C3]">{sanHistory[i * 2 + 1] ?? ''}</div>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>

            {/* Draw claim buttons */}
            {(gameStatus.canClaimThreefold || gameStatus.canClaimFiftyMove) && !completedGame && (
              <button
                type="button"
                onClick={() =>
                  finishGame('draw', gameStatus.canClaimThreefold ? 'threefold_repetition' : 'fifty_move_rule')
                }
                className="w-full rounded-[6px] py-2.5 text-[13px] font-medium bg-[#1E1910] border border-[#CBB47E]/50 text-[#E4D1A1] flex items-center justify-center gap-2 min-h-[42px]"
              >
                <Handshake className="w-4 h-4" />
                Yêu cầu hòa ({gameStatus.canClaimThreefold ? 'Lặp 3 lần' : 'Luật 50 nước'})
              </button>
            )}

            {/* Action buttons */}
            <div className="grid grid-cols-2 gap-2">
              {hintsEnabled && (
                <button
                  type="button"
                  onClick={handleRequestHint}
                  disabled={engineThinking || Boolean(completedGame)}
                  className="ch-btn-ghost rounded-[6px] py-2.5 text-[12.5px] font-medium disabled:opacity-40 flex items-center justify-center gap-1.5 min-h-[42px]"
                >
                  <Lightbulb className="w-4 h-4 text-[#6BB0FF]" />
                  Gợi ý
                </button>
              )}
              {undoEnabled && (
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={sanHistory.length === 0 || Boolean(completedGame)}
                  className="ch-btn-ghost rounded-[6px] py-2.5 text-[12.5px] font-medium disabled:opacity-40 flex items-center justify-center gap-1.5 min-h-[42px]"
                >
                  <Undo2 className="w-4 h-4" />
                  Đi lại
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyFen}
                className="ch-btn-ghost rounded-[6px] py-2.5 text-[12.5px] text-[#929AA8] flex items-center justify-center gap-1.5 min-h-[42px]"
              >
                <Copy className="w-3.5 h-3.5" />
                Sao chép FEN
              </button>
              <button
                type="button"
                onClick={handleExportPgn}
                className="ch-btn-ghost rounded-[6px] py-2.5 text-[12.5px] text-[#929AA8] flex items-center justify-center gap-1.5 min-h-[42px]"
              >
                <Download className="w-3.5 h-3.5" />
                Tải PGN
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  stopCharacterVoice();
                  setPhase('setup');
                }}
                className="ch-btn-ghost rounded-[6px] py-2.5 text-[12.5px] text-[#A4ACB9] min-h-[42px]"
              >
                Ván mới
              </button>
              <button
                type="button"
                onClick={() =>
                  settings.confirmResign
                    ? setConfirmResignOpen(true)
                    : finishGame(userColor === 'w' ? 'b' : 'w', 'resignation')
                }
                disabled={Boolean(completedGame)}
                className="rounded-[6px] py-2.5 text-[12.5px] font-medium bg-[#211013]/80 border border-[#D67878]/35 text-[#EBA3A3] hover:border-[#D67878]/70 disabled:opacity-40 flex items-center justify-center gap-1.5 min-h-[42px] transition-colors"
              >
                <Flag className="w-3.5 h-3.5" />
                Đầu hàng
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirm Resign Modal */}
      {confirmResignOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <div className="ch-card p-6 max-w-sm w-full space-y-4">
            <h3 className="text-lg font-bold text-[#F8FAFC]">Xác nhận đầu hàng?</h3>
            <p className="text-sm text-[#94A3B8]">Ván đấu sẽ kết thúc và lưu vào lịch sử.</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResignOpen(false)}
                className="rounded-xl py-2.5 text-sm font-medium bg-[#0B1120] border border-[#1E293B] text-[#F8FAFC] min-h-[44px]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmResignOpen(false);
                  finishGame(userColor === 'w' ? 'b' : 'w', 'resignation');
                }}
                className="rounded-xl py-2.5 text-sm font-semibold bg-[#EF4444] text-white min-h-[44px]"
              >
                Đầu hàng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Result Modal */}
      {completedGame && (
        <GameResultModal
          game={completedGame}
          onAnalyze={() =>
            navigate(`/analysis?gameId=${encodeURIComponent(completedGame.id)}&autoAnalyze=1`, {
              state: { pgn: completedGame.pgn, gameId: completedGame.id },
            })
          }
          onRematch={() => startNewGame(userColor)}
          onDownloadPgn={handleExportPgn}
          onHome={() => navigate('/')}
          onPlayCharacterLine={(line) => playCharacterLine(line, { force: true })}
        />
      )}
    </div>
  );
};
