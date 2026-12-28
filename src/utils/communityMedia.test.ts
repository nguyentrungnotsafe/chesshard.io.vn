import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyVideoUrl,
  encodeChessInviteMessage,
  formatFileSizeLabel,
  formatRelativeTimeVi,
  makeFriendPairId,
  matchesUserSearch,
  MAX_POST_IMAGES,
  MAX_STORAGE_VIDEO_BYTES,
  parseChessInviteMessage,
  parseYouTubeId,
  splitBase64IntoChunks,
  validateLargeVideoFile,
} from './communityMedia.ts';

test('makeFriendPairId produces deterministic sorted pair IDs and rejects self-pairing', () => {
  assert.equal(makeFriendPairId('userB', 'userA'), 'userA__userB');
  assert.equal(makeFriendPairId('userA', 'userB'), 'userA__userB');
  assert.throws(() => makeFriendPairId('same', 'same'));
  assert.throws(() => makeFriendPairId('', 'userB'));
});

test('parseYouTubeId and classifyVideoUrl safely validate HTTPS video links', () => {
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://youtube.com/watch?v=bad'), null);

  const yt = classifyVideoUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(yt?.provider, 'youtube');
  assert.equal(yt?.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

  const direct = classifyVideoUrl('https://cdn.example.com/clip.mp4');
  assert.equal(direct?.provider, 'direct');

  // Block insecure schemes
  assert.equal(classifyVideoUrl('http://cdn.example.com/clip.mp4'), null);
  assert.equal(classifyVideoUrl('javascript:alert(1)'), null);
  assert.equal(classifyVideoUrl('data:text/html,<script>alert(1)</script>'), null);
});

test('splitBase64IntoChunks splits payload cleanly without losing bytes', () => {
  const payload = 'abcdefghij';
  const chunks = splitBase64IntoChunks(payload, 4);
  assert.deepEqual(chunks, ['abcd', 'efgh', 'ij']);
  assert.equal(chunks.join(''), payload);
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

test('image ceiling supports multi-photo posts and video validator allows up to 1 GB', () => {
  assert.ok(MAX_POST_IMAGES >= 500);
  assert.equal(MAX_STORAGE_VIDEO_BYTES, 1024 * 1024 * 1024);

  assert.equal(validateLargeVideoFile({ type: 'video/mp4', size: 1024 * 1024 * 1024 }).ok, true);
  assert.equal(validateLargeVideoFile({ type: 'video/webm', size: 500 * 1024 * 1024 }).ok, true);
  assert.equal(validateLargeVideoFile({ type: 'video/mp4', size: 1024 * 1024 * 1024 + 1 }).ok, false);
  assert.equal(validateLargeVideoFile({ type: 'text/html', size: 1024 }).ok, false);

  assert.equal(formatFileSizeLabel(512), '1 KB');
  assert.equal(formatFileSizeLabel(2.5 * 1024 * 1024), '2.5 MB');
  assert.equal(formatFileSizeLabel(1024 * 1024 * 1024), '1.00 GB');
});


