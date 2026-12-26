import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMove,
  computeCentipawnLoss,
  computeMoveAccuracy,
  createEmptyClassificationCounts,
  findNextPlyByClassification,
  formatScore,
  getMaterialBalance,
  normalizeScoreToWhite,
  scoreToWinProbability,
} from './analysis';
import { CLASSIFICATION_META, CLASSIFICATION_ORDER } from './constants';

test('normalizeScoreToWhite flips Black perspective scores', () => {
  assert.deepEqual(normalizeScoreToWhite({ type: 'cp', value: 150 }, 'w'), { type: 'cp', value: 150 });
  assert.deepEqual(normalizeScoreToWhite({ type: 'cp', value: 150 }, 'b'), { type: 'cp', value: -150 });
  assert.deepEqual(normalizeScoreToWhite({ type: 'mate', value: 3 }, 'b'), { type: 'mate', value: -3 });
});

test('formatScore handles centipawn and mate scores', () => {
  assert.equal(formatScore({ type: 'cp', value: 0 }), '0.0');
  assert.equal(formatScore({ type: 'cp', value: 125 }), '+1.3');
  assert.equal(formatScore({ type: 'cp', value: -250 }), '-2.5');
  assert.equal(formatScore({ type: 'mate', value: 3 }), '+M3');
  assert.equal(formatScore({ type: 'mate', value: -2 }), '-M2');
});

test('computeMoveAccuracy stays bounded in [0, 100]', () => {
  assert.equal(computeMoveAccuracy(0), 100);
  assert.ok(computeMoveAccuracy(15) > 40 && computeMoveAccuracy(15) < 60);
  assert.equal(computeMoveAccuracy(200), 0);
});

test('computeCentipawnLoss measures missed mate cleanly', () => {
  const loss = computeCentipawnLoss({ type: 'mate', value: 2 }, { type: 'cp', value: 100 }, 'w');
  assert.equal(loss, 900);
  const zeroLoss = computeCentipawnLoss({ type: 'mate', value: 3 }, { type: 'mate', value: 2 }, 'w');
  assert.equal(zeroLoss, 0);
});

test('classifyMove identifies book, best, blunder, and missed win honestly', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const book = classifyMove({
    playedUci: 'e2e4',
    bestMoveUci: 'd2d4',
    evalBeforeWhite: { type: 'cp', value: 30 },
    evalAfterWhite: { type: 'cp', value: 25 },
    mover: 'w',
    isBook: true,
    fenBefore: startFen,
  });
  assert.equal(book.classification, 'book');

  const blunder = classifyMove({
    playedUci: 'f2f3',
    bestMoveUci: 'e2e4',
    evalBeforeWhite: { type: 'cp', value: 40 },
    evalAfterWhite: { type: 'cp', value: -450 },
    mover: 'w',
    isBook: false,
    fenBefore: startFen,
  });
  assert.equal(blunder.classification, 'blunder');

  const missedMate = classifyMove({
    playedUci: 'a2a3',
    bestMoveUci: 'd8h4',
    evalBeforeWhite: { type: 'mate', value: 2 },
    evalAfterWhite: { type: 'cp', value: 50 },
    mover: 'w',
    isBook: false,
    fenBefore: startFen,
  });
  assert.equal(missedMate.classification, 'missed_win');
});

test('getMaterialBalance reports captures and advantage', () => {
  const upQueen = getMaterialBalance('rnb1kbnr/pppp1ppp/8/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 1');
  assert.equal(upQueen.delta, 9);
  assert.ok(upQueen.capturedByWhite.includes('q'));
  assert.ok(scoreToWinProbability({ type: 'cp', value: 0 }, 'w') === 50);
});

test('CLASSIFICATION_ORDER includes all 10 distinct badge types with metadata', () => {
  assert.equal(CLASSIFICATION_ORDER.length, 10);
  assert.equal(new Set(CLASSIFICATION_ORDER).size, 10);
  const counts = createEmptyClassificationCounts();
  for (const key of CLASSIFICATION_ORDER) {
    assert.ok(key in counts, `Missing count key ${key}`);
    assert.ok(CLASSIFICATION_META[key].badgeColor.startsWith('#'));
    assert.ok(CLASSIFICATION_META[key].labelVi.length > 0);
  }
});

test('findNextPlyByClassification finds and wraps matching plies by classification and color', () => {
  const moves = [
    { ply: 1, classification: 'book' as const, color: 'w' as const },
    { ply: 2, classification: 'best' as const, color: 'b' as const },
    { ply: 3, classification: 'blunder' as const, color: 'w' as const },
    { ply: 4, classification: 'best' as const, color: 'b' as const },
    { ply: 5, classification: 'blunder' as const, color: 'w' as const },
  ];
  assert.equal(findNextPlyByClassification(moves, 'blunder', 0), 3);
  assert.equal(findNextPlyByClassification(moves, 'blunder', 3), 5);
  assert.equal(findNextPlyByClassification(moves, 'blunder', 5), 3);
  assert.equal(findNextPlyByClassification(moves, 'blunder', 0, 'b'), null);
  assert.equal(findNextPlyByClassification(moves, 'best', 2, 'b'), 4);
  assert.equal(findNextPlyByClassification(moves, 'brilliant', 0), null);
});
