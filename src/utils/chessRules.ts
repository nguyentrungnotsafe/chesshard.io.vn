import { Chess } from 'chess.js';
import type { TerminationReason } from '../types/chess';

export interface GameEndStatus {
  ended: boolean;
  winner: 'w' | 'b' | 'draw' | null;
  reason: TerminationReason | null;
  canClaimThreefold: boolean;
  canClaimFiftyMove: boolean;
}

/**
 * Inspects full FIDE / chess.js termination rules including fivefold repetition
 * and 75-move automatic draws plus threefold / 50-move claim eligibility.
 */
export function evaluateChessGameStatus(chess: Chess): GameEndStatus {
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    return { ended: true, winner, reason: 'checkmate', canClaimThreefold: false, canClaimFiftyMove: false };
  }

  if (chess.isStalemate()) {
    return { ended: true, winner: 'draw', reason: 'stalemate', canClaimThreefold: false, canClaimFiftyMove: false };
  }

  // Check halfmove clock for 75-move automatic draw (150 half-moves)
  const fenParts = chess.fen().split(' ');
  const halfMoveClock = Number(fenParts[4] ?? 0);
  if (halfMoveClock >= 150) {
    return {
      ended: true,
      winner: 'draw',
      reason: 'seventy_five_move_rule',
      canClaimThreefold: false,
      canClaimFiftyMove: true,
    };
  }

  // Check exact 5-fold repetition across position history
  const repetitionCount = countCurrentPositionRepetitions(chess);
  if (repetitionCount >= 5) {
    return {
      ended: true,
      winner: 'draw',
      reason: 'fivefold_repetition',
      canClaimThreefold: true,
      canClaimFiftyMove: halfMoveClock >= 100,
    };
  }

  if (chess.isInsufficientMaterial()) {
    return {
      ended: true,
      winner: 'draw',
      reason: 'insufficient_material',
      canClaimThreefold: false,
      canClaimFiftyMove: false,
    };
  }

  const canClaimThreefold = chess.isThreefoldRepetition() || repetitionCount >= 3;
  const canClaimFiftyMove = halfMoveClock >= 100;

  return {
    ended: false,
    winner: null,
    reason: null,
    canClaimThreefold,
    canClaimFiftyMove,
  };
}

export function countCurrentPositionRepetitions(chess: Chess): number {
  const history = chess.history({ verbose: true });
  const normalizeKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
  const currentKey = normalizeKey(chess.fen());

  if (history.length === 0) {
    return 1;
  }

  const counts = new Map<string, number>();
  const initialFen = history[0].before || chess.header().FEN || new Chess().fen();

  let temp: Chess;
  try {
    temp = new Chess(initialFen);
  } catch {
    return 1;
  }

  counts.set(normalizeKey(temp.fen()), 1);

  for (const m of history) {
    try {
      const applied = temp.move({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
      });
      if (!applied) break;
      const key = normalizeKey(temp.fen());
      counts.set(key, (counts.get(key) ?? 0) + 1);
    } catch {
      break;
    }
  }

  return counts.get(currentKey) ?? 1;
}

/**
 * Reconstructs a Chess instance with complete history from UCI moves so PGN
 * export and repetition rules remain accurate for both White and Black moves.
 */
export function reconstructChessGame(uciMoves: string[] | undefined, fallbackFen: string): Chess {
  if (uciMoves && uciMoves.length > 0) {
    try {
      const replay = new Chess();
      for (const uci of uciMoves) {
        if (!uci || uci.length < 4) throw new Error('Invalid UCI move');
        const move = replay.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (!move) throw new Error('Illegal replay move');
      }
      if (!fallbackFen || replay.fen().split(' ').slice(0, 4).join(' ') === fallbackFen.split(' ').slice(0, 4).join(' ')) {
        return replay;
      }
    } catch {
      // Fallback to loading FEN directly if move list was incomplete or from a custom position
    }
  }
  return new Chess(fallbackFen);
}

export function validateFen(fen: string): { valid: boolean; error?: string } {
  try {
    new Chess(fen.trim());
    return { valid: true };
  } catch {
    return { valid: false, error: 'Chuỗi FEN không hợp lệ.' };
  }
}

export function parsePgnToMoves(pgn: string): {
  valid: boolean;
  initialFen: string;
  sanMoves: string[];
  uciMoves: string[];
  error?: string;
} {
  try {
    const chess = new Chess();
    chess.loadPgn(pgn.trim());
    const verbose = chess.history({ verbose: true });
    if (verbose.length === 0) {
      return { valid: false, initialFen: new Chess().fen(), sanMoves: [], uciMoves: [], error: 'PGN không chứa nước đi nào.' };
    }
    const headers = chess.header();
    const initialFen = headers.FEN ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    return {
      valid: true,
      initialFen,
      sanMoves: verbose.map((m) => m.san),
      uciMoves: verbose.map((m) => `${m.from}${m.to}${m.promotion ?? ''}`),
    };
  } catch {
    return {
      valid: false,
      initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      sanMoves: [],
      uciMoves: [],
      error: 'Không thể đọc PGN. Vui lòng kiểm tra định dạng.',
    };
  }
}

export function uciToSan(fen: string, uci: string): string {
  if (!uci || uci.length < 4) return uci;
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    return move ? move.san : uci;
  } catch {
    return uci;
  }
}

export function uciLineToSan(fen: string, pv: string[], maxPlies = 6): string[] {
  const result: string[] = [];
  try {
    const chess = new Chess(fen);
    for (const uci of pv.slice(0, maxPlies)) {
      if (!uci || uci.length < 4) break;
      const move = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      if (!move) break;
      result.push(move.san);
    }
  } catch {
    // stop on invalid move
  }
  return result;
}
