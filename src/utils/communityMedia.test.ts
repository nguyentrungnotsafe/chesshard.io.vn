import assert from 'node:assert/strict';
import test from 'node:test';
import {
  encodeChessInviteMessage,
  formatRelativeTimeVi,
  makeFriendPairId,
  matchesUserSearch,
  MAX_POST_IMAGES,
  parseChessInviteMessage,
  resolveImageMime,
} from './communityMedia.ts';

test('makeFriendPairId produces deterministic sorted pair IDs and rejects self-pairing', () => {
  assert.equal(makeFriendPairId('userB', 'userA'), 'userA__userB');
  assert.equal(makeFriendPairId('userA', 'userB'), 'userA__userB');
  assert.throws(() => makeFriendPairId('same', 'same'));
  assert.throws(() => makeFriendPairId('', 'userB'));
});

test('resolveImageMime supports standard MIME and filename fallback while blocking unsafe types', () => {
  assert.equal(resolveImageMime({ type: 'image/jpeg', name: 'a.bin' }), 'image/jpeg');
  assert.equal(resolveImageMime({ type: 'image/webp', name: 'a.webp' }), 'image/webp');
  assert.equal(resolveImageMime({ type: '', name: 'photo.JPG' }), 'image/jpeg');
  assert.equal(resolveImageMime({ type: '', name: 'board.png' }), 'image/png');
  assert.equal(resolveImageMime({ type: 'image/svg+xml', name: 'bad.svg' }), '');
  assert.equal(resolveImageMime({ type: 'image/heic', name: 'iphone.heic' }), '');
  assert.ok(MAX_POST_IMAGES >= 500);
});

test('formatRelativeTimeVi and matchesUserSearch format and filter accurately', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTimeVi(now - 10_000, now), 'Vừa xong');
  assert.equal(formatRelativeTimeVi(now - 5 * 60_000, now), '5 phút trước');
  assert.equal(formatRelativeTimeVi(now - 3 * 3600_000, now), '3 giờ trước');
  assert.equal(formatRelativeTimeVi(now - 2 * 86400_000, now), '2 ngày trước');

  assert.equal(matchesUserSearch({ username: 'NguyenTrung', displayName: 'Trung Cờ' }, '@nguyentrung'), true);
  assert.equal(matchesUserSearch({ username: 'player1', displayName: 'Hoàng Tuấn' }, 'tuấn'), true);
  assert.equal(matchesUserSearch({ username: 'player1', displayName: 'Hoàng Tuấn' }, '   '), false);
  assert.equal(matchesUserSearch({ username: 'player1', displayName: 'Hoàng Tuấn' }, 'xyz'), false);
});

test('encodeChessInviteMessage and parseChessInviteMessage round-trip safely and reject invalid codes', () => {
  const encoded = encodeChessInviteMessage({
    code: 'ab12cd',
    label: 'Rapid 10+0',
    ranked: true,
    roomId: 'room_12345_ab12cd',
  });
  const parsed = parseChessInviteMessage(encoded);
  assert.deepEqual(parsed, {
    code: 'AB12CD',
    label: 'Rapid 10+0',
    ranked: true,
    roomId: 'room_12345_ab12cd',
  });
  assert.equal(parseChessInviteMessage('Hello friend!'), null);
  assert.equal(parseChessInviteMessage('[[CHESS_INVITE|bad!|5+0|1|room_1]]'), null);
  assert.throws(() =>
    encodeChessInviteMessage({ code: 'x', label: '5+0', ranked: false, roomId: 'room_1' }),
  );
});



