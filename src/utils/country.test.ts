import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCountryBadge,
  getCountryFlag,
  getCountryLabel,
  getRegionLabel,
  isSafePhotoUrl,
  isVietnamCountry,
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

test('avatar URL validator blocks unsafe schemes and resolves subpath presets cleanly', () => {
  assert.equal(isSafePhotoUrl(''), true);
  assert.equal(isSafePhotoUrl('https://example.com/avatar.png'), true);
  assert.equal(isSafePhotoUrl('http://example.com/avatar.jpg'), true);
  assert.equal(isSafePhotoUrl('/avatars/knight-blue.svg'), true);

  assert.equal(isSafePhotoUrl('javascript:alert(1)'), false);
  assert.equal(isSafePhotoUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafePhotoUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafePhotoUrl('/avatars/../../etc/passwd'), false);
  assert.equal(isSafePhotoUrl(`https://example.com/${'a'.repeat(500)}`), false);

  assert.equal(resolveAvatarUrl('/avatars/knight-blue.svg', '/chesshard.io.vn/'), '/chesshard.io.vn/avatars/knight-blue.svg');
  assert.equal(resolveAvatarUrl('https://example.com/a.png', '/chesshard.io.vn/'), 'https://example.com/a.png');
  assert.equal(resolveAvatarUrl('javascript:alert(1)', '/'), '');
});
