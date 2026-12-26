import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CHESS_SFX_PATHS, classifyMoveSoundKind, resolveChessSfxUrl } from './sound.ts';

test('all sliced wooden chess SFX files exist and stay compact', () => {
  const entries = Object.entries(CHESS_SFX_PATHS);
  assert.equal(entries.length, 4);
  for (const [key, relPath] of entries) {
    const absPath = path.resolve(process.cwd(), 'public', relPath);
    assert.equal(fs.existsSync(absPath), true, `Missing SFX asset for ${key}: ${absPath}`);
    const stat = fs.statSync(absPath);
    assert.ok(stat.size > 1000 && stat.size < 15000, `Unexpected SFX size for ${key}: ${stat.size} bytes`);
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
