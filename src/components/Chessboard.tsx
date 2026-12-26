import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type {
  AnimationSpeed,
  BoardThemeId,
  MoveClassification,
  PieceColor,
  PieceStyleId,
  PieceType,
} from '../types/chess';
import { BOARD_THEMES } from '../utils/constants';
import { ChessPieceSvg } from './ChessPieces';
import { MoveBadge } from './MoveBadge';

export interface BoardArrow {
  from: string;
  to: string;
  color: string; // e.g. '#168BFF' best move, '#EF4444' blunder
}

interface ChessboardProps {
  fen: string;
  orientation?: PieceColor;
  interactive?: boolean;
  allowedColors?: PieceColor[];
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  moveBadge?: { square: string; classification: MoveClassification } | null;
  boardTheme?: BoardThemeId;
  pieceStyle?: PieceStyleId;
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
  highlightLastMove?: boolean;
  autoQueen?: boolean;
  animationSpeed?: AnimationSpeed;
  moveDurationMs?: number;
  onMove?: (move: { from: string; to: string; promotion?: PieceType }) => boolean | void;
  sizeClassName?: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToGrid(square: string, orientation: PieceColor): { col: number; row: number } {
  const fileIdx = FILES.indexOf(square[0]);
  const rankNum = Number(square[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? 8 - rankNum : rankNum - 1;
  return { col, row };
}

function squareToPercent(square: string, orientation: PieceColor): { x: number; y: number } {
  const { col, row } = squareToGrid(square, orientation);
  return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
}

function countPieces(fen: string): number {
  const placement = fen.split(' ')[0] ?? '';
  let count = 0;
  for (const ch of placement) {
    if (/[pnbrqkPNBRQK]/.test(ch)) count++;
  }
  return count;
}

function detectCastleRookMove(from: string, to: string): { from: string; to: string } | null {
  if (from === 'e1' && to === 'g1') return { from: 'h1', to: 'f1' };
  if (from === 'e1' && to === 'c1') return { from: 'a1', to: 'd1' };
  if (from === 'e8' && to === 'g8') return { from: 'h8', to: 'f8' };
  if (from === 'e8' && to === 'c8') return { from: 'a8', to: 'd8' };
  return null;
}

export const Chessboard: React.FC<ChessboardProps> = ({
  fen,
  orientation = 'w',
  interactive = true,
  allowedColors = ['w', 'b'],
  lastMove = null,
  arrows = [],
  moveBadge = null,
  boardTheme = 'chesshard',
  pieceStyle = 'neo',
  showCoordinates = true,
  showLegalMoves = true,
  highlightLastMove = true,
  autoQueen = false,
  animationSpeed = 'normal',
  moveDurationMs,
  onMove,
  sizeClassName = 'ch-board-fit',
}) => {
  const theme = BOARD_THEMES[boardTheme] ?? BOARD_THEMES.chesshard;
  const boardRef = useRef<HTMLDivElement>(null);
  const pointerSelectedRef = useRef<Square | null>(null);
  const prevFenRef = useRef<string>(fen);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragOrigin, setDragOrigin] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square; color: PieceColor } | null>(null);
  const [animSeq, setAnimSeq] = useState(0);
  const [captureSquare, setCaptureSquare] = useState<string | null>(null);

  const effectiveDurationMs =
    animationSpeed === 'none'
      ? 0
      : moveDurationMs ?? (animationSpeed === 'fast' ? 200 : 380);

  useEffect(() => {
    const prevFen = prevFenRef.current;
    if (prevFen !== fen) {
      const captured = countPieces(fen) < countPieces(prevFen);
      prevFenRef.current = fen;
      if (effectiveDurationMs > 0 && lastMove) {
        setAnimSeq((s) => s + 1);
        if (captured) {
          setCaptureSquare(lastMove.to);
          const t = window.setTimeout(() => setCaptureSquare(null), 540);
          return () => window.clearTimeout(t);
        }
      }
      setCaptureSquare(null);
    }
  }, [fen, lastMove, effectiveDurationMs]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !showLegalMoves) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selectedSquare, showLegalMoves]);

  const checkKingSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq && sq.type === 'k' && sq.color === turn) {
          return sq.square;
        }
      }
    }
    return null;
  }, [chess]);

  const displayedFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const displayedRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();

  const attemptMove = (from: Square, to: Square) => {
    if (!interactive || !onMove) return;
    const piece = chess.get(from);
    if (!piece) return;
    const moves = chess.moves({ square: from, verbose: true });
    const match = moves.find((m) => m.to === to);
    if (!match) {
      // Allow re-selecting another own piece
      const targetPiece = chess.get(to);
      if (targetPiece && allowedColors.includes(targetPiece.color) && targetPiece.color === chess.turn()) {
        setSelectedSquare(to);
      } else {
        setSelectedSquare(null);
      }
      return;
    }

    if (match.promotion && !autoQueen) {
      setPendingPromotion({ from, to, color: piece.color });
      setSelectedSquare(null);
      return;
    }

    onMove({ from, to, promotion: match.promotion ? 'q' : undefined });
    setSelectedSquare(null);
  };

  const handleSquareClick = (sq: Square) => {
    if (!interactive) return;
    if (pendingPromotion) return;

    // Ignore the synthetic click fired immediately after pointerDown selected this square
    if (pointerSelectedRef.current === sq) {
      pointerSelectedRef.current = null;
      return;
    }
    pointerSelectedRef.current = null;

    if (selectedSquare && selectedSquare !== sq) {
      const piece = chess.get(sq);
      const moves = chess.moves({ square: selectedSquare, verbose: true });
      const canMove = moves.some((m) => m.to === sq);
      if (canMove) {
        attemptMove(selectedSquare, sq);
        return;
      }
      if (piece && allowedColors.includes(piece.color) && piece.color === chess.turn()) {
        setSelectedSquare(sq);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    const piece = chess.get(sq);
    if (piece && allowedColors.includes(piece.color) && piece.color === chess.turn()) {
      setSelectedSquare(selectedSquare === sq ? null : sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const getSquareFromPointer = (clientX: number, clientY: number): Square | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    if (relX < 0 || relX >= 1 || relY < 0 || relY >= 1) return null;
    const col = Math.floor(relX * 8);
    const row = Math.floor(relY * 8);
    return `${displayedFiles[col]}${displayedRanks[row]}` as Square;
  };

  const handlePointerDown = (e: React.PointerEvent, sq: Square) => {
    if (!interactive || e.button !== 0) return;
    const piece = chess.get(sq);
    if (piece && allowedColors.includes(piece.color) && piece.color === chess.turn()) {
      setDragOrigin(sq);
      if (selectedSquare !== sq) {
        pointerSelectedRef.current = sq;
        setSelectedSquare(sq);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragOrigin) return;
    const targetSq = getSquareFromPointer(e.clientX, e.clientY);
    if (targetSq && targetSq !== dragOrigin) {
      pointerSelectedRef.current = null;
      attemptMove(dragOrigin, targetSq);
    }
    setDragOrigin(null);
  };

  return (
    <div className={`relative select-none ${sizeClassName}`} data-testid="chessboard">
      <div
        ref={boardRef}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setDragOrigin(null)}
        className="chess-surface relative aspect-square w-full rounded-xl overflow-hidden border border-[#1E293B] shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
        role="grid"
        aria-label="Bàn cờ vua ChessHard"
      >
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
          {displayedRanks.map((rank, rIdx) =>
            displayedFiles.map((file, fIdx) => {
              const sq = `${file}${rank}` as Square;
              const isLight = (FILES.indexOf(file) + Number(rank)) % 2 === 1;
              const isSelected = selectedSquare === sq;
              const isLast = highlightLastMove && lastMove && (lastMove.from === sq || lastMove.to === sq);
              const isCheck = checkKingSquare === sq;
              const piece = chess.get(sq);
              const isLegalTarget = legalTargets.has(sq);
              const isCaptureTarget = legalTargets.get(sq) === true;

              // Detect sliding animation offset for the moved piece (and castling rook)
              let slideDelta: { dx: number; dy: number } | null = null;
              if (effectiveDurationMs > 0 && lastMove && animSeq > 0) {
                if (sq === lastMove.to && piece) {
                  const gFrom = squareToGrid(lastMove.from, orientation);
                  const gTo = squareToGrid(lastMove.to, orientation);
                  slideDelta = { dx: (gFrom.col - gTo.col) * 100, dy: (gFrom.row - gTo.row) * 100 };
                } else if (piece?.type === 'r') {
                  const castleRook = detectCastleRookMove(lastMove.from, lastMove.to);
                  if (castleRook && sq === castleRook.to) {
                    const gFrom = squareToGrid(castleRook.from, orientation);
                    const gTo = squareToGrid(castleRook.to, orientation);
                    slideDelta = { dx: (gFrom.col - gTo.col) * 100, dy: (gFrom.row - gTo.row) * 100 };
                  }
                }
              }

              let bg = isLight ? theme.light : theme.dark;
              if (isLast) bg = theme.lastMove;
              if (isSelected) bg = theme.selected;

              return (
                <button
                  key={sq}
                  type="button"
                  role="gridcell"
                  data-square={sq}
                  data-piece={piece ? `${piece.color}${piece.type}` : ''}
                  aria-label={`${sq}${piece ? ` ${piece.color === 'w' ? 'Trắng' : 'Đen'} ${piece.type.toUpperCase()}` : ' trống'}`}
                  onClick={() => handleSquareClick(sq)}
                  onPointerDown={(e) => handlePointerDown(e, sq)}
                  style={{ backgroundColor: bg }}
                  className={`relative w-full h-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4092FF] transition-colors duration-200 overflow-visible ${
                    slideDelta ? 'z-20' : ''
                  }`}
                >
                  {isCheck && (
                    <span
                      className="ch-check-pulse absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(239,68,68,0.88) 0%, rgba(239,68,68,0.34) 55%, rgba(239,68,68,0) 78%)',
                      }}
                    />
                  )}

                  {captureSquare === sq && (
                    <span
                      key={`cap-${animSeq}`}
                      className="ch-capture-ring absolute inset-[8%] rounded-full border-2 border-[#6BB0FF]/80 pointer-events-none z-10"
                    />
                  )}

                  {isLegalTarget && !isCaptureTarget && (
                    <span
                      className="ch-dot-pop w-[28%] h-[28%] rounded-full pointer-events-none"
                      style={{ backgroundColor: 'rgba(29, 114, 243, 0.45)' }}
                    />
                  )}

                  {isLegalTarget && isCaptureTarget && (
                    <span
                      className="ch-dot-pop absolute inset-[6%] rounded-full pointer-events-none border-[4px]"
                      style={{ borderColor: 'rgba(29, 114, 243, 0.62)' }}
                    />
                  )}

                  {piece && (
                    <div
                      key={slideDelta ? `slide-${animSeq}-${sq}` : `static-${sq}`}
                      style={
                        slideDelta
                          ? ({
                              '--ch-dx': `${slideDelta.dx}%`,
                              '--ch-dy': `${slideDelta.dy}%`,
                              animationDuration: `${effectiveDurationMs}ms`,
                            } as React.CSSProperties)
                          : undefined
                      }
                      className={`absolute inset-0 flex items-center justify-center pointer-events-none transition-transform duration-150 ${
                        slideDelta ? 'ch-piece-slide' : isSelected ? 'scale-[1.07] z-10 drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)]' : ''
                      }`}
                    >
                      <ChessPieceSvg color={piece.color} type={piece.type} style={pieceStyle} />
                    </div>
                  )}

                  {showCoordinates && fIdx === 0 && (
                    <span
                      className="absolute top-0.5 left-1 text-[10px] font-bold leading-none pointer-events-none opacity-85"
                      style={{ color: isLight ? theme.coordLight : theme.coordDark }}
                    >
                      {rank}
                    </span>
                  )}
                  {showCoordinates && rIdx === 7 && (
                    <span
                      className="absolute bottom-0.5 right-1 text-[10px] font-bold leading-none pointer-events-none opacity-85"
                      style={{ color: isLight ? theme.coordLight : theme.coordDark }}
                    >
                      {file}
                    </span>
                  )}
                </button>
              );
            }),
          )}
        </div>

        {/* SVG overlay for best-move (blue) & blunder (red) arrows */}
        {arrows.length > 0 && (
          <svg
            viewBox="0 0 100 100"
            className="ch-arrow-fade absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              {arrows.map((a, idx) => (
                <marker
                  key={`m-${idx}`}
                  id={`ch-arrow-${idx}`}
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.3"
                  refY="2"
                  orient="auto"
                >
                  <path d="M0,0 L4,2 L0,4 Z" fill={a.color} fillOpacity="0.9" />
                </marker>
              ))}
            </defs>
            {arrows.map((a, idx) => {
              const s = squareToPercent(a.from, orientation);
              const t = squareToPercent(a.to, orientation);
              const dx = t.x - s.x;
              const dy = t.y - s.y;
              const len = Math.hypot(dx, dy) || 1;
              const ex = t.x - (dx / len) * 2.8;
              const ey = t.y - (dy / len) * 2.8;
              return (
                <line
                  key={`l-${idx}`}
                  x1={s.x}
                  y1={s.y}
                  x2={ex}
                  y2={ey}
                  stroke={a.color}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeOpacity="0.86"
                  markerEnd={`url(#ch-arrow-${idx})`}
                />
              );
            })}
          </svg>
        )}

        {/* Pawn Promotion Picker */}
        {pendingPromotion && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/65">
            <div className="ch-card p-4 flex flex-col items-center gap-3">
              <p className="text-sm font-semibold text-[#F8FAFC]">Chọn quân phong cấp</p>
              <div className="flex items-center gap-2">
                {(['q', 'r', 'b', 'n'] as PieceType[]).map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    aria-label={`Phong cấp ${pt.toUpperCase()}`}
                    onClick={() => {
                      onMove?.({
                        from: pendingPromotion.from,
                        to: pendingPromotion.to,
                        promotion: pt,
                      });
                      setPendingPromotion(null);
                    }}
                    className="w-14 h-14 rounded-xl bg-[#0B1120] border border-[#1E293B] hover:border-[#168BFF] flex items-center justify-center transition-colors"
                  >
                    <ChessPieceSvg color={pendingPromotion.color} type={pt} style={pieceStyle} />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="text-xs text-[#94A3B8] hover:text-white"
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Move classification corner badge — rendered outside overflow-hidden grid so edge squares never clip */}
      {moveBadge && /^[a-h][1-8]$/.test(moveBadge.square) && (() => {
        const { col, row } = squareToGrid(moveBadge.square, orientation);
        const topPct = row === 0 ? 4.2 : row * 12.5 + 0.6;
        const leftPct = col === 7 ? 94.6 : (col + 1) * 12.5 - 0.6;
        return (
          <div
            className="absolute z-30 flex items-center justify-center pointer-events-none ch-dot-pop w-[21px] h-[21px] sm:w-[28px] sm:h-[28px]"
            style={{
              top: `${topPct}%`,
              left: `${leftPct}%`,
              transform: 'translate(-50%, -35%)',
            }}
            data-testid="board-move-badge"
            data-square={moveBadge.square}
          >
            <MoveBadge classification={moveBadge.classification} size="full" className="w-full h-full" elevated ring />
          </div>
        );
      })()}
    </div>
  );
};
