import { buildPublicAssetUrl } from './aiCharacters';

export interface CountryOption {
  code: string;
  nameVi: string;
  isVietnam: boolean;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'VN', nameVi: 'Việt Nam', isVietnam: true },
  { code: 'US', nameVi: 'Hoa Kỳ', isVietnam: false },
  { code: 'GB', nameVi: 'Anh', isVietnam: false },
  { code: 'JP', nameVi: 'Nhật Bản', isVietnam: false },
  { code: 'KR', nameVi: 'Hàn Quốc', isVietnam: false },
  { code: 'CN', nameVi: 'Trung Quốc', isVietnam: false },
  { code: 'TW', nameVi: 'Đài Loan', isVietnam: false },
  { code: 'SG', nameVi: 'Singapore', isVietnam: false },
  { code: 'TH', nameVi: 'Thái Lan', isVietnam: false },
  { code: 'MY', nameVi: 'Malaysia', isVietnam: false },
  { code: 'ID', nameVi: 'Indonesia', isVietnam: false },
  { code: 'PH', nameVi: 'Philippines', isVietnam: false },
  { code: 'IN', nameVi: 'Ấn Độ', isVietnam: false },
  { code: 'AU', nameVi: 'Úc', isVietnam: false },
  { code: 'CA', nameVi: 'Canada', isVietnam: false },
  { code: 'FR', nameVi: 'Pháp', isVietnam: false },
  { code: 'DE', nameVi: 'Đức', isVietnam: false },
  { code: 'NL', nameVi: 'Hà Lan', isVietnam: false },
  { code: 'ES', nameVi: 'Tây Ban Nha', isVietnam: false },
  { code: 'IT', nameVi: 'Ý', isVietnam: false },
  { code: 'PT', nameVi: 'Bồ Đào Nha', isVietnam: false },
  { code: 'PL', nameVi: 'Ba Lan', isVietnam: false },
  { code: 'NO', nameVi: 'Na Uy', isVietnam: false },
  { code: 'SE', nameVi: 'Thụy Điển', isVietnam: false },
  { code: 'CH', nameVi: 'Thụy Sĩ', isVietnam: false },
  { code: 'RU', nameVi: 'Nga', isVietnam: false },
  { code: 'UA', nameVi: 'Ukraina', isVietnam: false },
  { code: 'TR', nameVi: 'Thổ Nhĩ Kỳ', isVietnam: false },
  { code: 'BR', nameVi: 'Brazil', isVietnam: false },
  { code: 'AR', nameVi: 'Argentina', isVietnam: false },
  { code: 'MX', nameVi: 'Mexico', isVietnam: false },
  { code: 'INTL', nameVi: 'Quốc tế / Khác', isVietnam: false },
];

export const AVATAR_PRESETS = [
  { id: 'knight-blue', label: 'Mã Xanh', path: '/avatars/knight-blue.svg' },
  { id: 'king-gold', label: 'Vua Vàng', path: '/avatars/king-gold.svg' },
  { id: 'queen-silver', label: 'Hậu Bạc', path: '/avatars/queen-silver.svg' },
  { id: 'rook-slate', label: 'Xe Đá', path: '/avatars/rook-slate.svg' },
  { id: 'bishop-emerald', label: 'Tượng Ngọc', path: '/avatars/bishop-emerald.svg' },
  { id: 'crown-cobalt', label: 'Vương Miện', path: '/avatars/crown-cobalt.svg' },
] as const;

const COUNTRY_MAP = new Map(COUNTRY_OPTIONS.map((c) => [c.code, c]));

export function normalizeCountryCode(raw?: string | null): string {
  const cleaned = (raw ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (cleaned === 'INTL' || cleaned === 'GLOBAL' || cleaned === 'WORLD') return 'INTL';
  if (/^[A-Z]{2}$/.test(cleaned)) return cleaned;
  return 'VN';
}

export function isVietnamCountry(raw?: string | null): boolean {
  return normalizeCountryCode(raw) === 'VN';
}

/**
 * Converts a 2-letter ISO 3166-1 alpha-2 code into its Unicode flag emoji.
 * Falls back to 🌍 for INTL or non-standard codes.
 */
export function getCountryFlag(raw?: string | null): string {
  const code = normalizeCountryCode(raw);
  if (!/^[A-Z]{2}$/.test(code)) return '🌍';
  const offset = 0x1f1e6 - 65;
  return String.fromCodePoint(code.charCodeAt(0) + offset, code.charCodeAt(1) + offset);
}

export function getCountryLabel(raw?: string | null): string {
  const code = normalizeCountryCode(raw);
  const found = COUNTRY_MAP.get(code);
  if (found) return found.nameVi;
  return code === 'INTL' ? 'Quốc tế / Khác' : code;
}

export function getRegionLabel(raw?: string | null): 'Việt Nam' | 'Nước ngoài' {
  return isVietnamCountry(raw) ? 'Việt Nam' : 'Nước ngoài';
}

export function formatCountryBadge(raw?: string | null): string {
  return `${getCountryFlag(raw)} ${getCountryLabel(raw)}`;
}

const SAFE_LOCAL_AVATAR_RE = /^\/avatars\/[a-z0-9-]+\.svg$/;

export function isSafePhotoUrl(raw?: string | null): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  if (SAFE_LOCAL_AVATAR_RE.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveAvatarUrl(raw?: string | null, baseUrl?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || !isSafePhotoUrl(trimmed)) return '';
  if (SAFE_LOCAL_AVATAR_RE.test(trimmed)) {
    let resolvedBase = baseUrl;
    if (!resolvedBase) {
      try {
        const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
        resolvedBase = env?.BASE_URL || '/';
      } catch {
        resolvedBase = '/';
      }
    }
    return buildPublicAssetUrl(trimmed, resolvedBase);
  }
  return trimmed;
}
