import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AI_CHARACTERS,
  buildPublicAssetUrl,
  formatAiOpponentLabel,
  getAiCharacterById,
  getAiCharacterByPlayerId,
  pickCharacterLine,
  pickCharacterReaction,
  pickNormalMoveLine,
  resolveAiOpponent,
} from './aiCharacters';
import { AI_LEVELS } from './constants';

test('buildPublicAssetUrl supports root and GitHub Pages subpath bases', () => {
  assert.equal(
    buildPublicAssetUrl('assets/aistudio/Locket_1798288012602_88_99a1e1c9.webp', '/'),
    '/assets/aistudio/Locket_1798288012602_88_99a1e1c9.webp',
  );
  assert.equal(
    buildPublicAssetUrl('/assets/aistudio/Tho_i_008_929902e7.m4a', '/chesshard.io.vn/'),
    '/chesshard.io.vn/assets/aistudio/Tho_i_008_929902e7.m4a',
  );
  assert.equal(
    buildPublicAssetUrl('assets/aistudio/avatar.webp', '/chesshard.io.vn'),
    '/chesshard.io.vn/assets/aistudio/avatar.webp',
  );
});

test('AI_CHARACTERS includes Nguyễn Trung with ELO 563 and all 11 recorded voice clips on disk', () => {
  const trung = getAiCharacterById('nguyen_trung');
  assert.ok(trung);
  assert.equal(trung.name, 'Nguyễn Trung');
  assert.equal(trung.elo, 563);
  assert.equal(trung.avatarPublicPath, 'assets/aistudio/Locket_1798288012602_88_99a1e1c9.webp');
  assert.equal(trung.difficulty.skillLevel, 0);
  assert.equal(trung.difficulty.estimatedLabel, '563');

  const allVoiced = Object.values(trung.reactions)
    .flat()
    .map((l) => l.audioPublicPath)
    .filter((p): p is string => Boolean(p));

  assert.equal(allVoiced.length, 11);
  assert.equal(new Set(allVoiced).size, 11);
  for (const rel of allVoiced) {
    const diskPath = path.resolve(process.cwd(), 'public', rel);
    assert.equal(fs.existsSync(diskPath), true, `Missing voice asset: ${diskPath}`);
  }
  assert.ok(AI_CHARACTERS.length >= 1);
});

test('pickCharacterLine avoids repeating the last audio clip back-to-back', () => {
  const trung = getAiCharacterById('nguyen_trung');
  assert.ok(trung);

  const firstCap = pickCharacterLine(trung, 'capture', { random: () => 0 });
  const nextCap = pickCharacterLine(trung, 'capture', {
    avoidAudioPath: firstCap.audioPublicPath,
    random: () => 0,
  });
  assert.notEqual(nextCap.audioPublicPath, firstCap.audioPublicPath);

  const firstLost = pickCharacterLine(trung, 'playerCaptures', { random: () => 0 });
  const nextLost = pickCharacterLine(trung, 'playerCaptures', {
    avoidAudioPath: firstLost.audioPublicPath,
    random: () => 0,
  });
  assert.equal(firstLost.audioPublicPath, 'assets/aistudio/Tho_i_016_3bb14a36.m4a');
  assert.equal(nextLost.audioPublicPath, 'assets/aistudio/Tho_i_019_400ecf1c.m4a');
});

test('pickNormalMoveLine paces and rotates voiced taunts without consecutive repeats', () => {
  const trung = getAiCharacterById('nguyen_trung');
  assert.ok(trung);
  const m2 = pickNormalMoveLine(trung, 2, { random: () => 0 });
  assert.equal(m2.audioPublicPath, 'assets/aistudio/Tho_i_013_5e8895ee.m4a');

  const m4 = pickNormalMoveLine(trung, 4, { avoidAudioPath: m2.audioPublicPath, random: () => 0 });
  assert.equal(m4.audioPublicPath, 'assets/aistudio/Tho_i_018_9fef4b0d.m4a');

  const m5 = pickNormalMoveLine(trung, 5, { avoidAudioPath: m4.audioPublicPath });
  assert.equal(m5.audioPublicPath, undefined);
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

test('pickCharacterLine and pickCharacterReaction return valid deterministic Vietnamese lines', () => {
  const trung = getAiCharacterById('nguyen_trung');
  assert.ok(trung);
  const startLine = pickCharacterLine(trung, 'start', 0);
  assert.equal(startLine.text, trung.reactions.start[0].text);
  assert.equal(startLine.audioPublicPath, 'assets/aistudio/Tho_i_008_929902e7.m4a');
  assert.equal(pickCharacterReaction(trung, 'capture', 0), trung.reactions.capture[0].text);
  assert.ok(pickCharacterReaction(trung, 'playerWins').length > 0);
});
