export const MAX_POST_IMAGES = 500;
export const MAX_POST_MEDIA_TOTAL = 500;
export const MAX_POST_IMAGE_RAW_BYTES = 16 * 1024 * 1024;
export const MAX_POST_IMAGE_DATA_URL_LENGTH = 155000;
export const MAX_POST_IMAGE_MAX_EDGE = 960;

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const IMAGE_EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export function resolveImageMime(file: { type?: string; name?: string }): string {
  const direct = (file.type ?? '').toLowerCase().trim();
  if (ALLOWED_IMAGE_MIMES.has(direct)) return direct;
  const name = (file.name ?? '').toLowerCase().trim();
  const dot = name.lastIndexOf('.');
  if (dot >= 0) {
    const ext = name.slice(dot + 1);
    if (IMAGE_EXT_TO_MIME[ext]) return IMAGE_EXT_TO_MIME[ext];
  }
  return '';
}

export function makeFriendPairId(uidA: string, uidB: string): string {
  const a = uidA.trim();
  const b = uidB.trim();
  if (!a || !b || a === b) {
    throw new Error('Hai người dùng không hợp lệ.');
  }
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

export function sortPairUids(uidA: string, uidB: string): [string, string] {
  return uidA < uidB ? [uidA, uidB] : [uidB, uidA];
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
      reject(new Error('Không thể đọc tệp ảnh này.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Re-encodes any JPG/PNG/WebP image onto a canvas (stripping EXIF and blocking SVG)
 * and compresses it under MAX_POST_IMAGE_DATA_URL_LENGTH for Firestore media subcollections.
 */
export async function compressPostImage(file: File): Promise<{
  dataUrl: string;
  mime: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
}> {
  const mime = resolveImageMime(file);
  if (!mime) {
    throw new Error('Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP (ảnh HEIC vui lòng chuyển sang JPG trước khi đăng).');
  }
  if (file.size <= 0 || file.size > MAX_POST_IMAGE_RAW_BYTES) {
    throw new Error('Ảnh không hợp lệ hoặc quá 16 MB trước khi nén.');
  }

  const img = await loadFileAsImage(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Kích thước ảnh không hợp lệ.');
  }

  const scaleSteps = [MAX_POST_IMAGE_MAX_EDGE, 800, 640, 480];
  const formatAttempts: Array<{ mime: 'image/webp' | 'image/jpeg'; q: number }> = [
    { mime: 'image/webp', q: 0.78 },
    { mime: 'image/webp', q: 0.64 },
    { mime: 'image/webp', q: 0.5 },
    { mime: 'image/jpeg', q: 0.76 },
    { mime: 'image/jpeg', q: 0.6 },
    { mime: 'image/jpeg', q: 0.45 },
    { mime: 'image/jpeg', q: 0.34 },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');

  for (const maxEdge of scaleSteps) {
    const ratio = Math.min(1, maxEdge / Math.max(srcW, srcH));
    const outW = Math.max(1, Math.round(srcW * ratio));
    const outH = Math.max(1, Math.round(srcH * ratio));
    canvas.width = outW;
    canvas.height = outH;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#0A0E16';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);

    for (const attempt of formatAttempts) {
      const candidate = canvas.toDataURL(attempt.mime, attempt.q);
      if (
        candidate.startsWith(`data:${attempt.mime};base64,`) &&
        candidate.length <= MAX_POST_IMAGE_DATA_URL_LENGTH
      ) {
        return {
          dataUrl: candidate,
          mime: attempt.mime,
          width: outW,
          height: outH,
        };
      }
    }
  }

  throw new Error('Không thể nén ảnh đủ nhỏ để đăng. Vui lòng chọn ảnh nhẹ hơn.');
}

export function formatRelativeTimeVi(ts: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 45) return 'Vừa xong';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Date(ts).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function matchesUserSearch(
  user: { username: string; displayName: string },
  queryText: string,
): boolean {
  const clean = queryText.trim().toLowerCase().replace(/^@/, '');
  if (!clean) return false;
  return (
    user.username.toLowerCase().includes(clean) ||
    user.displayName.toLowerCase().includes(clean)
  );
}

export interface ChessInvitePayload {
  code: string;
  label: string;
  ranked: boolean;
  roomId: string;
}

const INVITE_CODE_RE = /^[A-Z0-9]{4,12}$/;
const INVITE_ROOM_ID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;
const INVITE_MSG_RE = /^\[\[CHESS_INVITE\|([A-Z0-9]{4,12})\|([^|\]]{1,24})\|([01])\|([a-zA-Z0-9_\-]{1,128})\]\]$/;

export function encodeChessInviteMessage(payload: ChessInvitePayload): string {
  const code = payload.code.trim().toUpperCase();
  const roomId = payload.roomId.trim();
  if (!INVITE_CODE_RE.test(code) || !INVITE_ROOM_ID_RE.test(roomId)) {
    throw new Error('Mã phòng cờ không hợp lệ.');
  }
  const label = payload.label.replace(/[|\]]/g, '').trim().slice(0, 24) || '5+0';
  const rankedBit = payload.ranked ? '1' : '0';
  return `[[CHESS_INVITE|${code}|${label}|${rankedBit}|${roomId}]]`;
}

export function parseChessInviteMessage(text: string): ChessInvitePayload | null {
  const m = text.trim().match(INVITE_MSG_RE);
  if (!m) return null;
  return {
    code: m[1],
    label: m[2].trim(),
    ranked: m[3] === '1',
    roomId: m[4],
  };
}

