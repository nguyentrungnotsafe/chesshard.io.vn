import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AI_CHARACTERS,
  buildPublicAssetUrl,
  formatAiOpponentLabel,
  getActiveAiCharacters,
  getAiCharacterById,
  getAiCharacterByPlayerId,
  getAiCharacterDaysRemaining,
  isAiCharacterExpired,
  pickChaoticMoveUci,
  pickCharacterFinishLine,
  pickCharacterLine,
  pickCharacterMoveLine,
  pickCharacterPlayerMoveLine,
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

test('AI_CHARACTERS includes Tuất with ELO 1, avatar on disk, and chaotic move selection', () => {
  const tuat = getAiCharacterById('tuat');
  assert.ok(tuat);
  assert.equal(tuat.name, 'Tuất');
  assert.equal(tuat.elo, 1);
  assert.equal(tuat.difficulty.estimatedLabel, '1');
  assert.equal(tuat.avatarPublicPath, 'assets/aistudio/176889891825598867889_d776e161.jpeg');
  const avatarPath = path.resolve(process.cwd(), 'public', tuat.avatarPublicPath);
  assert.equal(fs.existsSync(avatarPath), true, `Missing Tuất avatar: ${avatarPath}`);

  const resolved = resolveAiOpponent('tuat', 6, AI_LEVELS);
  assert.equal(resolved.opponentId, 'bot_tuat');
  assert.equal(resolved.opponentLabel, 'Tuất (1)');
  assert.equal(formatAiOpponentLabel(tuat, tuat.difficulty), 'Tuất (1)');
  assert.equal(getAiCharacterByPlayerId('bot_tuat')?.name, 'Tuất');
  assert.ok(pickCharacterReaction(tuat, 'start', 0).length > 0);

  const moves = [
    { from: 'a7', to: 'a6' },
    { from: 'h7', to: 'h5' },
    { from: 'e7', to: 'e8', promotion: 'q' },
  ];
  assert.equal(pickChaoticMoveUci(moves, () => 0), 'a7a6');
  assert.equal(pickChaoticMoveUci(moves, () => 0.99), 'e7e8q');
  assert.equal(pickChaoticMoveUci([]), null);
});

test('AI_CHARACTERS includes Nguyễn Hoàng Tuấn with ELO 2217 and avatar on disk', () => {
  const tuan = getAiCharacterById('nguyen_hoang_tuan');
  assert.ok(tuan);
  assert.equal(tuan.name, 'Nguyễn Hoàng Tuấn');
  assert.equal(tuan.elo, 2217);
  assert.equal(tuan.difficulty.estimatedLabel, '2217');
  assert.equal(tuan.difficulty.uciElo, 2217);
  assert.equal(tuan.difficulty.uciLimitStrength, true);
  assert.equal(tuan.difficulty.errorRate, 0);
  assert.equal(tuan.avatarPublicPath, 'assets/aistudio/images__1__66e51dd4.jpeg');
  const avatarPath = path.resolve(process.cwd(), 'public', tuan.avatarPublicPath);
  assert.equal(fs.existsSync(avatarPath), true, `Missing Nguyễn Hoàng Tuấn avatar: ${avatarPath}`);

  const resolved = resolveAiOpponent('nguyen_hoang_tuan', 6, AI_LEVELS);
  assert.equal(resolved.opponentId, 'bot_nguyen_hoang_tuan');
  assert.equal(resolved.opponentLabel, 'Nguyễn Hoàng Tuấn (2217)');
  assert.equal(formatAiOpponentLabel(tuan, tuan.difficulty), 'Nguyễn Hoàng Tuấn (2217)');
  assert.equal(getAiCharacterByPlayerId('bot_nguyen_hoang_tuan')?.name, 'Nguyễn Hoàng Tuấn');
  assert.ok(pickCharacterReaction(tuan, 'start', 0).length > 0);

  const allVoiced = Object.values(tuan.reactions)
    .flat()
    .map((l) => l.audioPublicPath)
    .filter((p): p is string => Boolean(p));
  assert.equal(allVoiced.length, 24);
  assert.equal(new Set(allVoiced).size, 24);
  for (const rel of allVoiced) {
    const diskPath = path.resolve(process.cwd(), 'public', rel);
    assert.equal(fs.existsSync(diskPath), true, `Missing NHT voice clip: ${diskPath}`);
  }

  // Exact move-accurate selection
  assert.equal(
    pickCharacterMoveLine(tuan, { piece: 'q', inCheck: true, isDoubleCheck: true, moveCount: 10 })?.audioPublicPath,
    'audio/nht/double_check.mp3',
  );
  assert.equal(
    pickCharacterMoveLine(tuan, { piece: 'q', moveCount: 6 }, { random: () => 0 })?.audioPublicPath,
    'audio/nht/queen_ru_di_nhau.mp3',
  );
  assert.equal(
    pickCharacterMoveLine(tuan, { piece: 'b', moveCount: 8 }, { random: () => 0 })?.audioPublicPath,
    'audio/nht/bishop_voi_chien.mp3',
  );
  const rookLine = pickCharacterMoveLine(tuan, { piece: 'r', moveCount: 8 }, { random: () => 0 });
  assert.ok(
    rookLine?.audioPublicPath === 'audio/nht/rook_container.mp3' ||
      rookLine?.audioPublicPath === 'audio/nht/rook_xe_buyt.mp3',
  );
  assert.equal(
    pickCharacterPlayerMoveLine(tuan, { isBongcloud: true })?.audioPublicPath,
    'audio/nht/bongcloud.mp3',
  );
  assert.equal(
    pickCharacterPlayerMoveLine(tuan, { captured: true })?.audioPublicPath,
    'audio/nht/player_cap_thang_lieu.mp3',
  );

  // Color-matched checkmate vs non-checkmate win
  const mateVsWhite = pickCharacterFinishLine(tuan, 'characterWins', { isCheckmate: true, opponentColor: 'w' });
  assert.equal(mateVsWhite.audioPublicPath, 'audio/nht/mate_sung_so.mp3');
  const mateVsBlack = pickCharacterFinishLine(tuan, 'characterWins', { isCheckmate: true, opponentColor: 'b' });
  assert.ok(mateVsBlack.text.includes('đen'));
  const timeoutWin = pickCharacterFinishLine(tuan, 'characterWins', { isCheckmate: false, opponentColor: 'b' });
  assert.equal(timeoutWin.audioPublicPath, undefined);
});

test('AI_CHARACTERS includes Phạm Hải Long with ELO 723, avatar on disk, and 30-day auto-expiry', () => {
  const long = AI_CHARACTERS.find((c) => c.id === 'pham_hai_long');
  assert.ok(long);
  assert.equal(long.name, 'Phạm Hải Long');
  assert.equal(long.elo, 723);
  assert.equal(long.difficulty.estimatedLabel, '723');
  assert.equal(long.avatarPublicPath, 'assets/aistudio/received_1749781373155252_c70ffd79.jpeg');

  const avatarPath = path.resolve(process.cwd(), 'public', long.avatarPublicPath);
  assert.equal(fs.existsSync(avatarPath), true, `Missing Phạm Hải Long avatar: ${avatarPath}`);

  assert.ok(long.createdAt && long.expiresAt);
  const createdMs = Date.parse(long.createdAt);
  const expiresMs = Date.parse(long.expiresAt);
  assert.equal(expiresMs - createdMs, 30 * 24 * 60 * 60 * 1000);

  // Active right after creation
  assert.equal(isAiCharacterExpired(long, createdMs + 1000), false);
  assert.equal(getAiCharacterDaysRemaining(long, createdMs + 1000), 30);
  assert.ok(getActiveAiCharacters(createdMs + 1000).some((c) => c.id === 'pham_hai_long'));
  assert.equal(getAiCharacterById('pham_hai_long', createdMs + 1000)?.name, 'Phạm Hải Long');

  // Automatically removed at and after expiry
  assert.equal(isAiCharacterExpired(long, expiresMs), true);
  assert.equal(getAiCharacterDaysRemaining(long, expiresMs), 0);
  assert.equal(getActiveAiCharacters(expiresMs).some((c) => c.id === 'pham_hai_long'), false);
  assert.equal(getAiCharacterById('pham_hai_long', expiresMs), null);
  assert.equal(getAiCharacterByPlayerId('bot_pham_hai_long', expiresMs), null);
  assert.equal(resolveAiOpponent('pham_hai_long', 6, AI_LEVELS, expiresMs).character, null);

  // Verify all 8 unique extracted voice clips exist on disk
  const allVoiced = Array.from(
    new Set(
      Object.values(long.reactions)
        .flat()
        .map((l) => l.audioPublicPath)
        .filter((p): p is string => Boolean(p)),
    ),
  );
  assert.equal(allVoiced.length, 8);
  for (const rel of allVoiced) {
    const diskPath = path.resolve(process.cwd(), 'public', rel);
    assert.equal(fs.existsSync(diskPath), true, `Missing PHL voice clip: ${diskPath}`);
  }

  // Exact move-accurate triggers
  assert.equal(pickCharacterLine(long, 'start', 0).audioPublicPath, 'audio/phl/start_chao.mp3');
  assert.equal(
    pickCharacterMoveLine(long, { piece: 'q', inCheck: true, moveCount: 8 })?.audioPublicPath,
    'audio/phl/check_de_y_vua.mp3',
  );
  assert.equal(
    pickCharacterMoveLine(long, { piece: 'n', captured: true, moveCount: 6 })?.audioPublicPath,
    'audio/phl/taunt_co_trinh_khong.mp3',
  );
  assert.equal(
    pickCharacterPlayerMoveLine(long, { inCheck: true })?.audioPublicPath,
    'audio/phl/checked_dinh_chieu.mp3',
  );
  const firstCap = pickCharacterPlayerMoveLine(long, { captured: true }, { random: () => 0 });
  assert.equal(firstCap?.audioPublicPath, 'audio/phl/player_capture_mat_co.mp3');
  const secondCap = pickCharacterPlayerMoveLine(
    long,
    { captured: true },
    { avoidAudioPath: firstCap?.audioPublicPath, random: () => 0 },
  );
  assert.equal(secondCap?.audioPublicPath, 'audio/phl/praise_dang_cap.mp3');
  assert.equal(
    pickCharacterFinishLine(long, 'characterWins', { isCheckmate: true, opponentColor: 'w' }).audioPublicPath,
    'audio/phl/win_qua_don_gian.mp3',
  );
  assert.equal(
    pickCharacterFinishLine(long, 'playerWins', { isCheckmate: true, opponentColor: 'w' }).audioPublicPath,
    'audio/phl/lose_thua_roi.mp3',
  );
});


