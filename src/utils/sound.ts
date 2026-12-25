let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx?.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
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

export function playChessSound(
  kind: 'move' | 'capture' | 'check' | 'castle' | 'gameover' | 'lowtime',
  enabled: boolean,
): void {
  if (!enabled) return;
  try {
    switch (kind) {
      case 'move':
        playTone(320, 0.07, 'triangle', 0.07);
        break;
      case 'capture':
        playTone(190, 0.11, 'sawtooth', 0.07);
        break;
      case 'castle':
        playTone(280, 0.07, 'triangle', 0.07);
        setTimeout(() => playTone(380, 0.09, 'triangle', 0.07), 85);
        break;
      case 'check':
        playTone(520, 0.12, 'square', 0.05);
        break;
      case 'lowtime':
        playTone(660, 0.08, 'sine', 0.06);
        break;
      case 'gameover':
        playTone(392, 0.14, 'triangle', 0.08);
        setTimeout(() => playTone(523, 0.22, 'triangle', 0.08), 140);
        break;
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
