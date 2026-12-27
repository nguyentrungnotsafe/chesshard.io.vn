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
const SAFE_DATA_IMAGE_RE = /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
const ALLOWED_UPLOAD_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const MAX_AVATAR_DATA_URL_LENGTH = 50000;
export const MAX_AVATAR_RAW_BYTES = 10 * 1024 * 1024; // 10 MB before compression
export const AVATAR_OUTPUT_SIZE = 256;

export function isAvatarDataUrl(raw?: string | null): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) return false;
  return SAFE_DATA_IMAGE_RE.test(trimmed);
}

export function isSafePhotoUrl(raw?: string | null): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return true;
  if (trimmed.length <= 100 && SAFE_LOCAL_AVATAR_RE.test(trimmed)) return true;
  if (isAvatarDataUrl(trimmed)) return true;
  if (trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

export function formatByteSizeKb(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function loadFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Không thể đọc tệp ảnh này. Vui lòng chọn ảnh PNG, JPG hoặc WebP hợp lệ.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Center-crops any PNG/JPEG/WebP file into a 256x256 square bitmap on a canvas
 * (stripping EXIF metadata and preventing SVG script uploads) and compresses it
 * under MAX_AVATAR_DATA_URL_LENGTH for direct account sync.
 */
export async function compressAvatarFile(file: File): Promise<{
  dataUrl: string;
  byteSize: number;
  format: 'webp' | 'jpeg';
}> {
  if (!ALLOWED_UPLOAD_MIME.has(file.type)) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.');
  }
  if (file.size <= 0) {
    throw new Error('Tệp ảnh không hợp lệ.');
  }
  if (file.size > MAX_AVATAR_RAW_BYTES) {
    throw new Error('Ảnh quá lớn (tối đa 10 MB trước khi nén). Vui lòng chọn ảnh nhẹ hơn.');
  }

  const img = await loadFileAsImage(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Kích thước ảnh không hợp lệ.');
  }

  const side = Math.min(srcW, srcH);
  const sx = Math.floor((srcW - side) / 2);
  const sy = Math.floor((srcH - side) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_OUTPUT_SIZE;
  canvas.height = AVATAR_OUTPUT_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Paint subtle dark backdrop so transparent PNGs look crisp on dark UI
  ctx.fillStyle = '#0A0E16';
  ctx.fillRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);

  const attempts: Array<{ mime: 'image/webp' | 'image/jpeg'; format: 'webp' | 'jpeg'; quality: number }> = [
    { mime: 'image/webp', format: 'webp', quality: 0.82 },
    { mime: 'image/webp', format: 'webp', quality: 0.72 },
    { mime: 'image/webp', format: 'webp', quality: 0.6 },
    { mime: 'image/jpeg', format: 'jpeg', quality: 0.78 },
    { mime: 'image/jpeg', format: 'jpeg', quality: 0.65 },
    { mime: 'image/jpeg', format: 'jpeg', quality: 0.5 },
    { mime: 'image/jpeg', format: 'jpeg', quality: 0.38 },
  ];

  for (const attempt of attempts) {
    const candidate = canvas.toDataURL(attempt.mime, attempt.quality);
    if (candidate.startsWith(`data:${attempt.mime};base64,`) && candidate.length <= MAX_AVATAR_DATA_URL_LENGTH) {
      return {
        dataUrl: candidate,
        byteSize: estimateDataUrlBytes(candidate),
        format: attempt.format,
      };
    }
  }

  throw new Error('Không thể nén ảnh đủ nhỏ để đồng bộ. Vui lòng chọn ảnh đơn giản hơn.');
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
