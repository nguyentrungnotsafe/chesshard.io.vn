import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateDataUrlBytes,
  formatByteSizeKb,
  formatCountryBadge,
  getCountryFlag,
  getCountryLabel,
  getRegionLabel,
  isAvatarDataUrl,
  isSafePhotoUrl,
  isVietnamCountry,
  MAX_AVATAR_DATA_URL_LENGTH,
  normalizeCountryCode,
  resolveAvatarUrl,
} from './country.ts';

test('country helpers return accurate flag emojis and distinguish Vietnam vs international', () => {
  assert.equal(normalizeCountryCode('vn'), 'VN');
  assert.equal(normalizeCountryCode('us'), 'US');
  assert.equal(normalizeCountryCode('INTL'), 'INTL');
  assert.equal(normalizeCountryCode(''), 'VN');

  assert.equal(getCountryFlag('VN'), '🇻🇳');
  assert.equal(getCountryFlag('US'), '🇺🇸');
  assert.equal(getCountryFlag('JP'), '🇯🇵');
  assert.equal(getCountryFlag('INTL'), '🌍');

  assert.equal(isVietnamCountry('VN'), true);
  assert.equal(isVietnamCountry('vn'), true);
  assert.equal(isVietnamCountry('US'), false);
  assert.equal(isVietnamCountry('INTL'), false);

  assert.equal(getRegionLabel('VN'), 'Việt Nam');
  assert.equal(getRegionLabel('KR'), 'Nước ngoài');
  assert.equal(getCountryLabel('VN'), 'Việt Nam');
  assert.equal(getCountryLabel('JP'), 'Nhật Bản');
  assert.equal(formatCountryBadge('VN'), '🇻🇳 Việt Nam');
  assert.equal(formatCountryBadge('US'), '🇺🇸 Hoa Kỳ');
});

test('avatar URL validator blocks unsafe schemes and allows bounded WebP/JPEG data URLs', () => {
  const validWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const validJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';
  const oversizedWebp = `data:image/webp;base64,${'A'.repeat(MAX_AVATAR_DATA_URL_LENGTH)}`;

  assert.equal(isSafePhotoUrl(''), true);
  assert.equal(isSafePhotoUrl('https://example.com/avatar.png'), true);
  assert.equal(isSafePhotoUrl('http://example.com/avatar.jpg'), true);
  assert.equal(isSafePhotoUrl('/avatars/knight-blue.svg'), true);
  assert.equal(isSafePhotoUrl(validWebp), true);
  assert.equal(isSafePhotoUrl(validJpeg), true);
  assert.equal(isAvatarDataUrl(validWebp), true);
  assert.equal(isAvatarDataUrl('https://example.com/a.png'), false);

  assert.equal(isSafePhotoUrl('javascript:alert(1)'), false);
  assert.equal(isSafePhotoUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafePhotoUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isSafePhotoUrl('data:image/webp;base64,not valid!!'), false);
  assert.equal(isSafePhotoUrl(oversizedWebp), false);
  assert.equal(isSafePhotoUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafePhotoUrl('/avatars/../../etc/passwd'), false);
  assert.equal(isSafePhotoUrl(`https://example.com/${'a'.repeat(500)}`), false);

  assert.equal(resolveAvatarUrl('/avatars/knight-blue.svg', '/chesshard.io.vn/'), '/chesshard.io.vn/avatars/knight-blue.svg');
  assert.equal(resolveAvatarUrl('https://example.com/a.png', '/chesshard.io.vn/'), 'https://example.com/a.png');
  assert.equal(resolveAvatarUrl(validWebp, '/chesshard.io.vn/'), validWebp);
  assert.equal(resolveAvatarUrl('javascript:alert(1)', '/'), '');

  assert.ok(estimateDataUrlBytes(validWebp) > 20);
  assert.equal(formatByteSizeKb(18432), '18 KB');
});
