import { buildPublicAssetUrl } from './aiCharacters';

export type ChessSoundKind = 'move' | 'capture' | 'check' | 'castle' | 'gameover' | 'lowtime' | 'draw_declined';

export const CHESS_SFX_PATHS = {
  moveA: 'audio/chess/move-a.mp3',
  moveB: 'audio/chess/move-b.mp3',
  castleRook: 'audio/chess/castle-rook.mp3',
  capture: 'audio/chess/capture.mp3',
  check: 'audio/chess/check.mp3',
  drawDeclined: 'audio/chess/draw-declined.mp3',
} as const;

type SfxKey = keyof typeof CHESS_SFX_PATHS;

let audioCtx: AudioContext | null = null;
const bufferCache = new Map<SfxKey, AudioBuffer>();
let preloadPromise: Promise<void> | null = null;
let moveToggle = false;
let unlockListenerBound = false;

export function resolveChessSfxUrl(relativePath: string, baseUrl = '/'): string {
  return buildPublicAssetUrl(relativePath, baseUrl);
}

function getBaseUrl(): string {
  try {
    const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
    return env?.BASE_URL || '/';
  } catch {
    return '/';
  }
}

export function classifyMoveSoundKind(move: {
  inCheck?: boolean;
  san?: string;
  flags?: string;
  captured?: string | null;
}): 'check' | 'castle' | 'capture' | 'move' {
  if (move.inCheck || (move.san && (move.san.includes('+') || move.san.includes('#')))) {
    return 'check';
  }
  if (
    (move.flags && (move.flags.includes('k') || move.flags.includes('q'))) ||
    (move.san && move.san.includes('O-O'))
  ) {
    return 'castle';
  }
  if (move.captured || (move.san && move.san.includes('x'))) {
    return 'capture';
  }
  return 'move';
}

export function didDrawOfferGetDeclined(
  prevDeclinedAt: number | null | undefined,
  nextDeclinedAt: number | null | undefined,
): boolean {
  return typeof nextDeclinedAt === 'number' && nextDeclinedAt > 0 && nextDeclinedAt !== prevDeclinedAt;
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx?.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function preloadChessSounds(): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve();
  }
  if (bufferCache.size === Object.keys(CHESS_SFX_PATHS).length) {
    return Promise.resolve();
  }
  if (preloadPromise) return preloadPromise;

  const ctx = getCtx();
  if (!ctx) return Promise.resolve();

  const base = getBaseUrl();
  const entries = Object.entries(CHESS_SFX_PATHS) as Array<[SfxKey, string]>;

  preloadPromise = Promise.all(
    entries.map(async ([key, relPath]) => {
      if (bufferCache.has(key)) return;
      try {
        const res = await fetch(resolveChessSfxUrl(relPath, base));
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr.slice(0));
        bufferCache.set(key, decoded);
      } catch {
        // Ignore individual decode/fetch failures and fall back to synthesized tones
      }
    }),
  )
    .then(() => undefined)
    .finally(() => {
      if (bufferCache.size < entries.length) {
        preloadPromise = null;
      }
    });

  return preloadPromise;
}

if (typeof window !== 'undefined' && !unlockListenerBound) {
  unlockListenerBound = true;
  const warm = () => {
    void preloadChessSounds();
  };
  window.addEventListener('pointerdown', warm, { once: true, passive: true });
  window.addEventListener('keydown', warm, { once: true, passive: true });
}

function playBuffer(key: SfxKey, gainVal = 0.95, delaySec = 0): boolean {
  const ctx = getCtx();
  const buffer = bufferCache.get(key);
  if (!ctx || !buffer) return false;
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = buffer;
  gain.gain.setValueAtTime(gainVal, ctx.currentTime + delaySec);
  source.connect(gain);
  gain.connect(ctx.destination);
  source.start(ctx.currentTime + delaySec);
  return true;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export function playChessSound(kind: ChessSoundKind, enabled: boolean): void {
  if (!enabled) return;
  try {
    switch (kind) {
      case 'move': {
        moveToggle = !moveToggle;
        const key: SfxKey = moveToggle ? 'moveA' : 'moveB';
        if (!playBuffer(key, 0.95)) {
          void preloadChessSounds();
          playTone(320, 0.07, 'triangle', 0.07);
        }
        break;
      }
      case 'capture': {
        if (!playBuffer('capture', 1.0)) {
          void preloadChessSounds();
          playTone(190, 0.11, 'sawtooth', 0.07);
        }
        break;
      }
      case 'castle': {
        const playedFirst = playBuffer('moveA', 0.92, 0);
        const playedSecond = playBuffer('castleRook', 0.88, 0.095);
        if (!playedFirst || !playedSecond) {
          void preloadChessSounds();
          if (!playedFirst) {
            playTone(280, 0.07, 'triangle', 0.07);
            setTimeout(() => playTone(380, 0.09, 'triangle', 0.07), 85);
          }
        }
        break;
      }
      case 'check': {
        if (!playBuffer('check', 1.0)) {
          void preloadChessSounds();
          if (typeof Audio !== 'undefined') {
            const audio = new Audio(resolveChessSfxUrl(CHESS_SFX_PATHS.check, getBaseUrl()));
            audio.volume = 0.95;
            audio.play().catch(() => {
              playTone(1174.66, 0.16, 'triangle', 0.18);
              setTimeout(() => playTone(1760, 0.14, 'triangle', 0.14), 75);
            });
          } else {
            playTone(1174.66, 0.16, 'triangle', 0.18);
            setTimeout(() => playTone(1760, 0.14, 'triangle', 0.14), 75);
          }
        }
        break;
      }
      case 'lowtime':
        playTone(660, 0.08, 'sine', 0.06);
        break;
      case 'gameover':
        playTone(392, 0.14, 'triangle', 0.08);
        setTimeout(() => playTone(523, 0.22, 'triangle', 0.08), 140);
        break;
      case 'draw_declined': {
        if (!playBuffer('drawDeclined', 0.95)) {
          void preloadChessSounds();
          if (typeof Audio !== 'undefined') {
            const audio = new Audio(resolveChessSfxUrl(CHESS_SFX_PATHS.drawDeclined, getBaseUrl()));
            audio.volume = 0.92;
            audio.play().catch(() => {});
          }
        }
        break;
      }
    }
  } catch {
    // ignore autoplay restriction errors
  }
}

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function mapFirebaseErrorVi(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
    return 'Email hoặc mật khẩu không chính xác.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'Địa chỉ email này đã được đăng ký.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Mật khẩu quá yếu. Vui lòng dùng ít nhất 6 ký tự.';
  }
  if (msg.includes('auth/invalid-email')) {
    return 'Địa chỉ email không hợp lệ.';
  }
  if (msg.includes('auth/requires-recent-login')) {
    return 'Vui lòng đăng nhập lại để xác minh bảo mật trước khi đổi mật khẩu.';
  }
  if (msg.includes('auth/provider-already-linked')) {
    return 'Tài khoản này đã được cài đặt mật khẩu trước đó.';
  }
  if (msg.includes('auth/credential-already-in-use')) {
    return 'Thông tin đăng nhập này đã được liên kết với một tài khoản khác.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Bạn đã thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Cửa sổ đăng nhập Google đã bị đóng.';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Phương thức đăng nhập Email/Mật khẩu chưa được bật trong Firebase Console. Bạn có thể đăng nhập bằng Google ngay lúc này.';
  }
  if (msg.includes('auth/network-request-failed')) {
    return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra internet.';
  }
  return 'Đã xảy ra lỗi. Vui lòng thử lại sau.';
}
