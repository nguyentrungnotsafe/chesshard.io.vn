import { Chess } from 'chess.js';
import type { EngineScore, MoveClassification, PieceColor, PieceType } from '../types/chess';

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Convert an engine score (White's perspective) into winning probability in [0, 100]
 * using the logistic curve widely used for centipawn-to-win% conversion.
 */
export function scoreToWinProbability(score: EngineScore, perspective: PieceColor = 'w'): number {
  const signedCp =
    score.type === 'mate'
      ? score.value > 0
        ? 10000 - Math.min(Math.abs(score.value), 50) * 10
        : -10000 + Math.min(Math.abs(score.value), 50) * 10
      : score.value;

  const orientedCp = perspective === 'w' ? signedCp : -signedCp;
  const clamped = Math.max(-2000, Math.min(2000, orientedCp));
  const raw = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  return Math.max(0, Math.min(100, raw));
}

export function scoreToEvalBarPercent(score: EngineScore): number {
  if (score.type === 'mate') {
    return score.value > 0 ? 100 : 0;
  }
  return scoreToWinProbability(score, 'w');
}

export function formatScore(score: EngineScore): string {
  if (score.type === 'mate') {
    if (score.value === 0) return '#';
    return `${score.value > 0 ? '+' : '-'}M${Math.abs(score.value)}`;
  }
  const pawns = score.value / 100;
  const sign = pawns > 0 ? '+' : '';
  return `${sign}${pawns.toFixed(1)}`;
}

/**
 * Convert a centipawn/mate score reported by UCI (always side-to-move perspective)
 * into White's perspective.
 */
export function normalizeScoreToWhite(rawScore: EngineScore, sideToMove: PieceColor): EngineScore {
  if (sideToMove === 'w') return { ...rawScore };
  return {
    type: rawScore.type,
    value: rawScore.value === 0 ? 0 : -rawScore.value,
  };
}

/**
 * Compute centipawn loss from the mover's perspective.
 * Mate scores are treated separately with bounded penalty values.
 */
export function computeCentipawnLoss(
  evalBeforeWhite: EngineScore,
  evalAfterWhite: EngineScore,
  mover: PieceColor,
): number {
  const beforeMover = mover === 'w' ? evalBeforeWhite : { type: evalBeforeWhite.type, value: -evalBeforeWhite.value };
  const afterMover = mover === 'w' ? evalAfterWhite : { type: evalAfterWhite.type, value: -evalAfterWhite.value };

  if (beforeMover.type === 'mate' && afterMover.type === 'mate') {
    if (beforeMover.value > 0 && afterMover.value > 0) {
      return afterMover.value <= beforeMover.value ? 0 : Math.min(120, (afterMover.value - beforeMover.value) * 20);
    }
    if (beforeMover.value > 0 && afterMover.value <= 0) return 900;
    return 0;
  }

  const toEffectiveCp = (s: EngineScore) => {
    if (s.type === 'cp') return Math.max(-1000, Math.min(1000, s.value));
    return s.value > 0 ? 1000 : -1000;
  };

  return Math.max(0, toEffectiveCp(beforeMover) - toEffectiveCp(afterMover));
}

export function computeMoveAccuracy(winProbLoss: number): number {
  const clamped = Math.max(0, winProbLoss);
  const acc = 103.1668 * Math.exp(-0.04354 * clamped) - 3.1669;
  return Math.max(0, Math.min(100, Number(acc.toFixed(1))));
}

export function computeAverageAccuracy(winProbLosses: number[]): number {
  if (winProbLosses.length === 0) return 100;
  const total = winProbLosses.reduce((sum, l) => sum + computeMoveAccuracy(l), 0);
  return Number((total / winProbLosses.length).toFixed(1));
}

export function getMaterialBalance(fen: string): {
  whiteMaterial: number;
  blackMaterial: number;
  delta: number; // + favors White
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
} {
  const chess = new Chess(fen);
  const startCounts: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const whiteCounts: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const blackCounts: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq) continue;
      if (sq.color === 'w') whiteCounts[sq.type]++;
      else blackCounts[sq.type]++;
    }
  }

  let whiteMaterial = 0;
  let blackMaterial = 0;
  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];
  const order: PieceType[] = ['q', 'r', 'b', 'n', 'p'];

  for (const p of order) {
    whiteMaterial += whiteCounts[p] * PIECE_VALUES[p];
    blackMaterial += blackCounts[p] * PIECE_VALUES[p];
    for (let i = 0; i < Math.max(0, startCounts[p] - blackCounts[p]); i++) {
      capturedByWhite.push(p);
    }
    for (let i = 0; i < Math.max(0, startCounts[p] - whiteCounts[p]); i++) {
      capturedByBlack.push(p);
    }
  }

  return {
    whiteMaterial,
    blackMaterial,
    delta: whiteMaterial - blackMaterial,
    capturedByWhite,
    capturedByBlack,
  };
}

export function isVerifiedTacticalSacrifice(
  fenBefore: string,
  moveUci: string,
  mover: PieceColor,
): boolean {
  try {
    const chess = new Chess(fenBefore);
    const from = moveUci.slice(0, 2);
    const to = moveUci.slice(2, 4);
    const promotion = moveUci.length > 4 ? (moveUci[4] as PieceType) : undefined;
    const movingPiece = chess.get(from as never);
    if (!movingPiece || movingPiece.type === 'p' || movingPiece.type === 'k') return false;

    const captured = chess.get(to as never);
    const moveRes = chess.move({ from, to, promotion });
    if (!moveRes) return false;

    const moverValue = PIECE_VALUES[movingPiece.type];
    const capturedValue = captured ? PIECE_VALUES[captured.type] : 0;
    const isAttackedByOpponent = chess.isAttacked(to as never, mover === 'w' ? 'b' : 'w');

    // Only count as sacrifice if moved piece is strictly higher value than capture and lands attacked
    return isAttackedByOpponent && moverValue >= capturedValue + 2;
  } catch {
    return false;
  }
}

export interface ClassifyMoveParams {
  playedUci: string;
  bestMoveUci: string;
  evalBeforeWhite: EngineScore;
  evalAfterWhite: EngineScore;
  mover: PieceColor;
  isBook: boolean;
  fenBefore: string;
  secondBestCpGap?: number;
}

export function classifyMove(params: ClassifyMoveParams): {
  classification: MoveClassification;
  cpLoss: number;
  winProbBefore: number;
  winProbAfter: number;
  winProbLoss: number;
} {
  const { playedUci, bestMoveUci, evalBeforeWhite, evalAfterWhite, mover, isBook, fenBefore, secondBestCpGap } = params;

  const winProbBefore = scoreToWinProbability(evalBeforeWhite, mover);
  const winProbAfter = scoreToWinProbability(evalAfterWhite, mover);
  const winProbLoss = Math.max(0, Number((winProbBefore - winProbAfter).toFixed(2)));
  const cpLoss = computeCentipawnLoss(evalBeforeWhite, evalAfterWhite, mover);

  if (isBook) {
    return { classification: 'book', cpLoss, winProbBefore, winProbAfter, winProbLoss };
  }

  const beforeMoverVal = mover === 'w' ? evalBeforeWhite.value : -evalBeforeWhite.value;
  const afterMoverVal = mover === 'w' ? evalAfterWhite.value : -evalAfterWhite.value;
  const missedForcedMate =
    evalBeforeWhite.type === 'mate' &&
    beforeMoverVal > 0 &&
    (evalAfterWhite.type !== 'mate' || afterMoverVal <= 0);

  if (missedForcedMate || (winProbBefore >= 78 && winProbAfter <= 52 && playedUci !== bestMoveUci)) {
    return { classification: 'missed_win', cpLoss, winProbBefore, winProbAfter, winProbLoss };
  }

  if (playedUci === bestMoveUci || cpLoss <= 12) {
    if (
      playedUci === bestMoveUci &&
      isVerifiedTacticalSacrifice(fenBefore, playedUci, mover) &&
      winProbAfter >= 52
    ) {
      return { classification: 'brilliant', cpLoss, winProbBefore, winProbAfter, winProbLoss };
    }
    if (playedUci === bestMoveUci && (secondBestCpGap ?? 0) >= 150 && winProbAfter >= 45) {
      return { classification: 'great', cpLoss, winProbBefore, winProbAfter, winProbLoss };
    }
    return { classification: 'best', cpLoss, winProbBefore, winProbAfter, winProbLoss };
  }

  if (winProbLoss <= 3.5 || cpLoss <= 30) {
    return { classification: 'excellent', cpLoss, winProbBefore, winProbAfter, winProbLoss };
  }
  if (winProbLoss <= 7.5 || cpLoss <= 65) {
    return { classification: 'good', cpLoss, winProbBefore, winProbAfter, winProbLoss };
  }
  if (winProbLoss <= 14 || cpLoss <= 140) {
    return { classification: 'inaccuracy', cpLoss, winProbBefore, winProbAfter, winProbLoss };
  }
  if (winProbLoss <= 24 || cpLoss <= 260) {
    return { classification: 'mistake', cpLoss, winProbBefore, winProbAfter, winProbLoss };
  }
  return { classification: 'blunder', cpLoss, winProbBefore, winProbAfter, winProbLoss };
}

export function createEmptyClassificationCounts(): Record<MoveClassification, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    missed_win: 0,
  };
}

/**
 * Return the next ply matching a given move classification (and optional color),
 * wrapping back to the first match after the current selection.
 */
export function findNextPlyByClassification(
  moves: Array<{ ply: number; classification: MoveClassification; color: PieceColor }>,
  classification: MoveClassification,
  currentPly: number,
  color?: PieceColor,
): number | null {
  const matches = moves.filter(
    (m) => m.classification === classification && (color === undefined || m.color === color),
  );
  if (matches.length === 0) return null;
  const after = matches.find((m) => m.ply > currentPly);
  return after ? after.ply : matches[0].ply;
}
