export const MAX_POST_IMAGES = 500;
export const MAX_POST_VIDEOS = 10;
export const MAX_POST_MEDIA_TOTAL = 510;
export const MAX_POST_IMAGE_RAW_BYTES = 12 * 1024 * 1024;
export const MAX_POST_IMAGE_DATA_URL_LENGTH = 155000;
export const MAX_POST_IMAGE_MAX_EDGE = 960;
export const MAX_POST_VIDEO_BYTES = 2 * 1024 * 1024; // 2 MB inline Firestore chunk upload
export const MAX_STORAGE_VIDEO_BYTES = 1024 * 1024 * 1024; // 1 GB direct Firebase Storage upload
export const VIDEO_CHUNK_BASE64_LENGTH = 340000;
export const MAX_VIDEO_CHUNKS = 10;

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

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

export function parseYouTubeId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_ID_RE.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v') ?? '';
      if (YOUTUBE_ID_RE.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function classifyVideoUrl(
  rawUrl: string,
): { url: string; provider: 'youtube' | 'direct'; embedUrl?: string } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const ytId = parseYouTubeId(trimmed);
    if (ytId) {
      return {
        url: `https://www.youtube.com/watch?v=${ytId}`,
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
      };
    }
    return {
      url: parsed.toString(),
      provider: 'direct',
    };
  } catch {
    return null;
  }
}

export function splitBase64IntoChunks(base64Payload: string, chunkSize = VIDEO_CHUNK_BASE64_LENGTH): string[] {
  const clean = base64Payload.trim();
  if (!clean) return [];
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += chunkSize) {
    chunks.push(clean.slice(i, i + chunkSize));
  }
  return chunks;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const blockSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += blockSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + blockSize));
  }
  return btoa(binary);
}

export function base64ChunksToBlobUrl(orderedBase64Chunks: string[], mime: string): string {
  const combined = orderedBase64Chunks.join('');
  const binary = atob(combined);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: ALLOWED_VIDEO_MIMES.has(mime) ? mime : 'video/mp4' });
  return URL.createObjectURL(blob);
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
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.');
  }
  if (file.size <= 0 || file.size > MAX_POST_IMAGE_RAW_BYTES) {
    throw new Error('Ảnh không hợp lệ hoặc quá 12 MB trước khi nén.');
  }

  const img = await loadFileAsImage(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Kích thước ảnh không hợp lệ.');
  }

  const scaleSteps = [MAX_POST_IMAGE_MAX_EDGE, 760, 600];
  const formatAttempts: Array<{ mime: 'image/webp' | 'image/jpeg'; q: number }> = [
    { mime: 'image/webp', q: 0.78 },
    { mime: 'image/webp', q: 0.65 },
    { mime: 'image/webp', q: 0.5 },
    { mime: 'image/jpeg', q: 0.74 },
    { mime: 'image/jpeg', q: 0.58 },
    { mime: 'image/jpeg', q: 0.44 },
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

export async function readAndChunkVideoFile(file: File): Promise<{
  videoId: string;
  mime: 'video/mp4' | 'video/webm' | 'video/quicktime';
  chunks: string[];
  byteSize: number;
}> {
  if (!ALLOWED_VIDEO_MIMES.has(file.type)) {
    throw new Error('Chỉ hỗ trợ video định dạng MP4, WebM hoặc MOV.');
  }
  if (file.size <= 0) {
    throw new Error('Tệp video không hợp lệ.');
  }
  if (file.size > MAX_POST_VIDEO_BYTES) {
    throw new Error('Video tải trực tiếp tối đa 2 MB. Với video dài hơn, hãy dán liên kết YouTube hoặc link MP4.');
  }

  const buffer = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const chunks = splitBase64IntoChunks(base64, VIDEO_CHUNK_BASE64_LENGTH);
  if (chunks.length === 0 || chunks.length > MAX_VIDEO_CHUNKS) {
    throw new Error('Video vượt giới hạn lưu trữ trực tiếp. Vui lòng dùng liên kết YouTube hoặc MP4.');
  }

  return {
    videoId: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    mime: file.type as 'video/mp4' | 'video/webm' | 'video/quicktime',
    chunks,
    byteSize: file.size,
  };
}

export function validateLargeVideoFile(file: { type: string; size: number }): {
  ok: boolean;
  error?: string;
} {
  if (!ALLOWED_VIDEO_MIMES.has(file.type)) {
    return { ok: false, error: 'Chỉ hỗ trợ video định dạng MP4, WebM hoặc MOV.' };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'Tệp video không hợp lệ.' };
  }
  if (file.size > MAX_STORAGE_VIDEO_BYTES) {
    return { ok: false, error: 'Video vượt quá giới hạn 1 GB. Vui lòng chọn tệp ≤ 1 GB hoặc dán liên kết YouTube.' };
  }
  return { ok: true };
}

export function formatFileSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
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

