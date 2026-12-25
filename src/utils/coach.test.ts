import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRuleBasedVietnameseExplanation } from './coach';

test('coach generates grounded Vietnamese opening book explanation', () => {
  const text = generateRuleBasedVietnameseExplanation({
    moveNumber: 1,
    color: 'w',
    san: 'e4',
    uci: 'e2e4',
    bestMoveSan: 'e4',
    bestMoveUci: 'e2e4',
    fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    evalBefore: { type: 'cp', value: 20 },
    evalAfter: { type: 'cp', value: 25 },
    cpLoss: 0,
    classification: 'book',
    openingName: "King's Pawn Opening",
  });
  assert.match(text, /khai cuộc/i);
});

test('coach reports verified missed forced mate accurately', () => {
  const text = generateRuleBasedVietnameseExplanation({
    moveNumber: 12,
    color: 'w',
    san: 'a3',
    uci: 'a2a3',
    bestMoveSan: 'Qh5',
    bestMoveUci: 'd1h5',
    fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
    fenAfter: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/P4P2/1PPPP2P/RNBQKBNR b KQkq - 0 2',
    evalBefore: { type: 'mate', value: 3 },
    evalAfter: { type: 'cp', value: 20 },
    cpLoss: 900,
    classification: 'missed_win',
  });
  assert.match(text, /chiếu hết sau 3 nước/);
  assert.match(text, /Qh5/);
});
