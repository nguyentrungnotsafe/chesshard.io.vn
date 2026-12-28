import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  CHESS_SFX_PATHS,
  classifyMoveSoundKind,
  didDrawOfferGetDeclined,
  resolveChessSfxUrl,
} from './sound.ts';

test('all chess SFX files exist and stay within expected size bounds', () => {
  const entries = Object.entries(CHESS_SFX_PATHS);
  assert.equal(entries.length, 6);
  for (const [key, relPath] of entries) {
    const absPath = path.resolve(process.cwd(), 'public', relPath);
    assert.equal(fs.existsSync(absPath), true, `Missing SFX asset for ${key}: ${absPath}`);
    const stat = fs.statSync(absPath);
    if (key === 'drawDeclined') {
      assert.ok(stat.size > 10000 && stat.size < 100000, `Unexpected drawDeclined size: ${stat.size} bytes`);
    } else {
      assert.ok(stat.size > 1000 && stat.size < 15000, `Unexpected SFX size for ${key}: ${stat.size} bytes`);
    }
  }
});

test('resolveChessSfxUrl handles root and GitHub Pages subpath base URLs', () => {
  assert.equal(resolveChessSfxUrl(CHESS_SFX_PATHS.moveA, '/'), '/audio/chess/move-a.mp3');
  assert.equal(
    resolveChessSfxUrl(CHESS_SFX_PATHS.capture, '/chesshard.io.vn/'),
    '/chesshard.io.vn/audio/chess/capture.mp3',
  );
  assert.equal(
    resolveChessSfxUrl(CHESS_SFX_PATHS.castleRook, '/chesshard.io.vn'),
    '/chesshard.io.vn/audio/chess/castle-rook.mp3',
  );
  assert.equal(
    resolveChessSfxUrl(CHESS_SFX_PATHS.check, '/chesshard.io.vn/'),
    '/chesshard.io.vn/audio/chess/check.mp3',
  );
  assert.equal(
    resolveChessSfxUrl(CHESS_SFX_PATHS.drawDeclined, '/chesshard.io.vn/'),
    '/chesshard.io.vn/audio/chess/draw-declined.mp3',
  );
});

test('classifyMoveSoundKind enforces check > castle > capture > move priority', () => {
  assert.equal(classifyMoveSoundKind({ inCheck: true, captured: 'p', flags: 'c', san: 'Qxf7+' }), 'check');
  assert.equal(classifyMoveSoundKind({ san: 'O-O+' }), 'check');
  assert.equal(classifyMoveSoundKind({ san: 'O-O-O#' }), 'check');
  assert.equal(classifyMoveSoundKind({ flags: 'k', san: 'O-O' }), 'castle');
  assert.equal(classifyMoveSoundKind({ flags: 'q', san: 'O-O-O' }), 'castle');
  assert.equal(classifyMoveSoundKind({ san: 'O-O' }), 'castle');
  assert.equal(classifyMoveSoundKind({ captured: 'n', san: 'Bxc6' }), 'capture');
  assert.equal(classifyMoveSoundKind({ san: 'exd5' }), 'capture');
  assert.equal(classifyMoveSoundKind({ flags: 'n', san: 'Nf3' }), 'move');
  assert.equal(classifyMoveSoundKind({}), 'move');
});

test('didDrawOfferGetDeclined triggers strictly on a new positive decline timestamp', () => {
  assert.equal(didDrawOfferGetDeclined(null, null), false);
  assert.equal(didDrawOfferGetDeclined(undefined, undefined), false);
  assert.equal(didDrawOfferGetDeclined(null, 1735280000000), true);
  assert.equal(didDrawOfferGetDeclined(undefined, 1735280000000), true);
  assert.equal(didDrawOfferGetDeclined(1735280000000, 1735280000000), false);
  assert.equal(didDrawOfferGetDeclined(1735280000000, 1735280005000), true);
  assert.equal(didDrawOfferGetDeclined(1735280000000, null), false);
  assert.equal(didDrawOfferGetDeclined(null, 0), false);
});
