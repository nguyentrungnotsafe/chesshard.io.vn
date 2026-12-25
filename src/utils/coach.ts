import { Chess } from 'chess.js';
import type { EngineScore, MoveClassification, PieceColor } from '../types/chess';
import { formatScore, getMaterialBalance } from './analysis';

export interface CoachContext {
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  bestMoveSan: string;
  bestMoveUci: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  cpLoss: number;
  classification: MoveClassification;
  openingName?: string;
}

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);
const PIECE_NAMES_VI: Record<string, string> = {
  p: 'Tốt',
  n: 'Mã',
  b: 'Tượng',
  r: 'Xe',
  q: 'Hậu',
  k: 'Vua',
};

function getGamePhase(fen: string, moveNumber: number): 'opening' | 'middlegame' | 'endgame' {
  const mat = getMaterialBalance(fen);
  const totalNonKing = mat.whiteMaterial + mat.blackMaterial;
  if (moveNumber <= 10 && totalNonKing >= 60) return 'opening';
  if (totalNonKing <= 28) return 'endgame';
  return 'middlegame';
}

function describePieceByUci(fen: string, uci: string): string | null {
  try {
    const chess = new Chess(fen);
    const sq = uci.slice(2, 4);
    const target = chess.get(sq as never);
    if (!target) return null;
    return PIECE_NAMES_VI[target.type] ?? null;
  } catch {
    return null;
  }
}

/**
 * Generates grounded Vietnamese chess coaching strictly from verified Stockfish analysis.
 * Never fabricates forced mates or unverified tactics.
 */
export function generateRuleBasedVietnameseExplanation(ctx: CoachContext): string {
  const {
    moveNumber,
    color,
    san,
    bestMoveSan,
    bestMoveUci,
    fenBefore,
    fenAfter,
    evalBefore,
    evalAfter,
    cpLoss,
    classification,
    openingName,
  } = ctx;

  const sideLabel = color === 'w' ? 'Trắng' : 'Đen';
  const phase = getGamePhase(fenBefore, moveNumber);
  const evalBeforeMover = color === 'w' ? evalBefore.value : -evalBefore.value;
  const evalAfterMover = color === 'w' ? evalAfter.value : -evalAfter.value;
  const toSquare = ctx.uci.slice(2, 4);
  const isCastle = san === 'O-O' || san === 'O-O-O';
  const bestCapture = describePieceByUci(fenBefore, bestMoveUci);

  if (classification === 'book') {
    return openingName
      ? `Nước đi lý thuyết thuộc khai cuộc ${openingName}. Giúp phát triển quân nhịp nhàng và tranh chấp trung tâm.`
      : 'Đây là một nước đi khai cuộc tiêu chuẩn được Stockfish ghi nhận trong sách khai cuộc.';
  }

  if (classification === 'brilliant') {
    return `Nước đi thiên tài (${san})! Theo Stockfish, đây là đòn hy sinh/tổ hợp chiến thuật hiếm thấy giúp duy trì hoặc nâng cao ưu thế (${formatScore(evalAfter)}).`;
  }

  if (classification === 'great') {
    return `Nước đi xuất sắc (${san})! Đây là phương án duy nhất giữ ưu thế rõ rệt theo tính toán của Stockfish.`;
  }

  if (classification === 'missed_win') {
    if (evalBefore.type === 'mate' && evalBeforeMover > 0) {
      return `Bạn đã bỏ lỡ cơ hội chiếu hết sau ${Math.abs(evalBeforeMover)} nước. Nước mạnh nhất là ${bestMoveSan}.`;
    }
    return `Bạn đã bỏ lỡ lợi thế thắng rõ rệt (${formatScore(evalBefore)} → ${formatScore(evalAfter)}). Hãy xem lại phương án ${bestMoveSan}.`;
  }

  if (classification === 'best') {
    if (isCastle) {
      return 'Nước nhập thành chuẩn xác giúp đưa Vua vào vị trí an toàn và kết nối hai Xe.';
    }
    if (CENTER_SQUARES.has(toSquare) && phase === 'opening') {
      return 'Đây là nước đi tốt nhất giúp kiểm soát trung tâm và mở đường cho các quân khác phát triển.';
    }
    return `Nước đi tối ưu nhất của ${sideLabel} theo Stockfish (${formatScore(evalAfter)}).`;
  }

  if (classification === 'excellent' || classification === 'good') {
    if (isCastle) {
      return 'Nhập thành hợp lý giúp bảo vệ Vua sớm trong giai đoạn khai cuộc.';
    }
    if (phase === 'endgame') {
      return `Nước đi ${classification === 'excellent' ? 'rất tốt' : 'tốt'} ở tàn cuộc. Phương án tối ưu nhất máy gợi ý là ${bestMoveSan}.`;
    }
    return `Nước đi ${classification === 'excellent' ? 'rất tốt' : 'ổn định'}, chỉ kém nhẹ so với phương án ${bestMoveSan} (-${(cpLoss / 100).toFixed(2)} tốt).`;
  }

  // Inaccuracy / Mistake / Blunder
  const matBefore = getMaterialBalance(fenBefore).delta;
  const matAfter = getMaterialBalance(fenAfter).delta;
  const lostMaterial = color === 'w' ? matBefore - matAfter : matAfter - matBefore;

  if (evalAfter.type === 'mate' && evalAfterMover < 0) {
    return `Sai lầm nghiêm trọng! Nước ${san} để đối thủ có đường chiếu hết sau ${Math.abs(evalAfterMover)} nước. Nên chơi ${bestMoveSan}.`;
  }

  if (bestCapture && (classification === 'mistake' || classification === 'blunder')) {
    return `Nước ${san} làm mất khoảng ${(cpLoss / 100).toFixed(1)} điểm tốt. Bạn đã bỏ lỡ cơ hội bắt quân ${bestCapture} bằng nước ${bestMoveSan}.`;
  }

  if (lostMaterial >= 3 && (classification === 'mistake' || classification === 'blunder')) {
    return `Cảnh báo lực lượng: Nước ${san} khiến bạn chịu bất lợi chất nặng. Hãy ưu tiên ${bestMoveSan} để giữ thế cờ (${formatScore(evalBefore)} → ${formatScore(evalAfter)}).`;
  }

  let checkWarning = '';
  try {
    const chessAfter = new Chess(fenAfter);
    if (chessAfter.inCheck()) {
      checkWarning = ' Vua đối phương bị chiếu nhưng vẫn cần kiểm tra phản đòn.';
    }
  } catch {
    // ignore invalid fen
  }

  if (phase === 'opening') {
    return `${classification === 'inaccuracy' ? 'Thiếu chính xác' : classification === 'mistake' ? 'Sai lầm' : 'Sai lầm nghiêm trọng'} ở khai cuộc (${formatScore(evalBefore)} → ${formatScore(evalAfter)}). Bạn nên cân nhắc ${bestMoveSan} để phát triển quân và bảo vệ Vua sớm.${checkWarning}`;
  }

  if (phase === 'endgame') {
    return `Trong tàn cuộc, nước ${san} làm giảm đánh giá (-${(cpLoss / 100).toFixed(2)} tốt). Phương án chuẩn hơn theo Stockfish là ${bestMoveSan}.`;
  }

  return `Nước ${san} khiến thế trận ${sideLabel} suy yếu (${formatScore(evalBefore)} → ${formatScore(evalAfter)}). Stockfish khuyến nghị chơi ${bestMoveSan} để giữ cấu trúc tốt và an toàn cho Vua.`;
}
