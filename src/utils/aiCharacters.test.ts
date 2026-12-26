import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_CHARACTERS,
  buildPublicAssetUrl,
  formatAiOpponentLabel,
  getAiCharacterById,
  getAiCharacterByPlayerId,
  pickCharacterReaction,
  resolveAiOpponent,
} from './aiCharacters';
import { AI_LEVELS } from './constants';

test('buildPublicAssetUrl supports root and GitHub Pages subpath bases', () => {
  assert.equal(
    buildPublicAssetUrl('assets/aistudio/Locket_1798288012602_88_99a1e1c9.webp', '/'),
    '/assets/aistudio/Locket_1798288012602_88_99a1e1c9.webp',
  );
  assert.equal(
    buildPublicAssetUrl('/assets/aistudio/Locket_1798288012602_88_99a1e1c9.webp', '/chesshard.io.vn/'),
    '/chesshard.io.vn/assets/aistudio/Locket_1798288012602_88_99a1e1c9.webp',
  );
  assert.equal(
    buildPublicAssetUrl('assets/aistudio/avatar.webp', '/chesshard.io.vn'),
    '/chesshard.io.vn/assets/aistudio/avatar.webp',
  );
});

test('AI_CHARACTERS includes Nguyễn Trung with ELO 563 and attached avatar path', () => {
  const trung = getAiCharacterById('nguyen_trung');
  assert.ok(trung);
  assert.equal(trung.name, 'Nguyễn Trung');
  assert.equal(trung.elo, 563);
  assert.equal(trung.avatarPublicPath, 'assets/aistudio/Locket_1798288012602_88_99a1e1c9.webp');
  assert.equal(trung.difficulty.skillLevel, 0);
  assert.equal(trung.difficulty.estimatedLabel, '563');
  assert.ok(AI_CHARACTERS.length >= 1);
});

test('getAiCharacterByPlayerId resolves bot_ prefixed IDs only', () => {
  assert.equal(getAiCharacterByPlayerId('bot_nguyen_trung')?.name, 'Nguyễn Trung');
  assert.equal(getAiCharacterByPlayerId('stockfish_6'), null);
  assert.equal(getAiCharacterByPlayerId('guest'), null);
  assert.equal(getAiCharacterByPlayerId(null), null);
});

test('resolveAiOpponent switches cleanly between character and Stockfish level', () => {
  const charOpponent = resolveAiOpponent('nguyen_trung', 6, AI_LEVELS);
  assert.equal(charOpponent.character?.name, 'Nguyễn Trung');
  assert.equal(charOpponent.opponentId, 'bot_nguyen_trung');
  assert.equal(charOpponent.opponentLabel, 'Nguyễn Trung (563)');
  assert.equal(charOpponent.difficulty.estimatedLabel, '563');

  const stockOpponent = resolveAiOpponent(null, 6, AI_LEVELS);
  assert.equal(stockOpponent.character, null);
  assert.equal(stockOpponent.opponentId, 'stockfish_6');
  assert.equal(stockOpponent.opponentLabel, 'Stockfish Cấp 6 (1200)');
});

test('formatAiOpponentLabel handles character, standard level, and extreme level', () => {
  const trung = getAiCharacterById('nguyen_trung');
  assert.ok(trung);
  assert.equal(formatAiOpponentLabel(trung, trung.difficulty), 'Nguyễn Trung (563)');
  assert.equal(formatAiOpponentLabel(null, AI_LEVELS[5]), 'Stockfish Cấp 6 (1200)');
  assert.equal(formatAiOpponentLabel(null, AI_LEVELS[15]), 'CHESSHARD EXTREME (4000+)');
});

test('pickCharacterReaction returns valid deterministic Vietnamese lines', () => {
  const trung = getAiCharacterById('nguyen_trung');
  assert.ok(trung);
  const startLine = pickCharacterReaction(trung, 'start', 0);
  assert.equal(startLine, trung.reactions.start[0]);
  const captureLine = pickCharacterReaction(trung, 'capture', 1);
  assert.equal(captureLine, trung.reactions.capture[1]);
  assert.ok(pickCharacterReaction(trung, 'playerWins').length > 0);
});
