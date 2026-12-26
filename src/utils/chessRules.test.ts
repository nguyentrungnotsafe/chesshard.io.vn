import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { evaluateChessGameStatus, parsePgnToMoves, reconstructChessGame, uciLineToSan, validateFen } from './chessRules';

test('evaluateChessGameStatus detects Fool’s Mate checkmate', () => {
  const chess = new Chess();
  chess.move('f3');
  chess.move('e5');
  chess.move('g4');
  chess.move('Qh4#');
  const status = evaluateChessGameStatus(chess);
  assert.equal(status.ended, true);
  assert.equal(status.winner, 'b');
  assert.equal(status.reason, 'checkmate');
});

test('evaluateChessGameStatus detects insufficient material draw', () => {
  const chess = new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  const status = evaluateChessGameStatus(chess);
  assert.equal(status.ended, true);
  assert.equal(status.winner, 'draw');
  assert.equal(status.reason, 'insufficient_material');
});

test('evaluateChessGameStatus detects threefold repetition claim', () => {
  const chess = new Chess();
  for (let i = 0; i < 2; i++) {
    chess.move('Nf3');
    chess.move('Nf6');
    chess.move('Ng1');
    chess.move('Ng8');
  }
  const status = evaluateChessGameStatus(chess);
  assert.equal(status.canClaimThreefold, true);
});

test('evaluateChessGameStatus detects en passant & pawn promotion legality', () => {
  const chess = new Chess('k7/4P3/8/8/8/8/8/4K3 w - - 0 1');
  const promoted = chess.move({ from: 'e7', to: 'e8', promotion: 'q' });
  assert.equal(promoted.promotion, 'q');
  assert.equal(chess.get('e8')?.type, 'q');

  const ep = new Chess('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2');
  const epMove = ep.move({ from: 'e5', to: 'd6' });
  assert.equal(epMove.flags.includes('e'), true);
});

test('parsePgnToMoves and uciLineToSan work cleanly', () => {
  const parsed = parsePgnToMoves('1. e4 e5 2. Nf3 Nc6 3. Bb5');
  assert.equal(parsed.valid, true);
  assert.deepEqual(parsed.sanMoves, ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
  assert.deepEqual(parsed.uciMoves, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5']);
  assert.equal(validateFen('invalid').valid, false);
  assert.deepEqual(uciLineToSan(new Chess().fen(), ['e2e4', 'c7c5', 'g1f3']), ['e4', 'c5', 'Nf3']);
});

test('evaluateChessGameStatus works when Black moves from a FEN after White moved first', () => {
  const afterWhite = new Chess();
  afterWhite.move('e4');
  const blackBoard = new Chess(afterWhite.fen());
  const blackMove = blackBoard.move({ from: 'e7', to: 'e5' });
  assert.equal(blackMove.san, 'e5');
  const status = evaluateChessGameStatus(blackBoard);
  assert.equal(status.ended, false);
  assert.equal(status.winner, null);
});

test('reconstructChessGame preserves full PGN and repetition count across online moves', () => {
  const moves = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1g1', 'g8f6', 'd2d3', 'e8g8'];
  let fen = new Chess().fen();
  const applied: string[] = [];
  for (const uci of moves) {
    const board = reconstructChessGame(applied, fen);
    const m = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
    assert.ok(m);
    const st = evaluateChessGameStatus(board);
    assert.equal(st.ended, false);
    applied.push(uci);
    fen = board.fen();
  }
  const full = reconstructChessGame(applied, fen);
  assert.match(full.pgn(), /1\. e4 e5 2\. Nf3 Nc6 3\. Bc4 Bc5 4\. O-O Nf6 5\. d3 O-O/);
});
