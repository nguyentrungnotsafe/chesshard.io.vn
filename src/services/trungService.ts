import type { BoardArrow } from '../components/Chessboard';
import type { EngineScore, PieceColor } from '../types/chess';

export type MaleVoiceId = 'Charon' | 'Fenrir' | 'Puck';
export type TrungMode = 'play' | 'lesson' | 'analyze';
export type TrungArrowRole = 'best' | 'threat' | 'plan' | 'blunder';

export interface TrungArrow {
  from: string;
  to: string;
  role: TrungArrowRole;
}

export class TrungApiError extends Error {
  public readonly code: string;
  constructor(message: string, code = 'UPSTREAM_ERROR') {
    super(message);
    this.name = 'TrungApiError';
    this.code = code;
  }
}

export interface TrungChatResponse {
  reply: string;
  arrows: TrungArrow[];
  source: 'gemini';
}

export interface TrungTtsResponse {
  audioBase64: string;
  mimeType: string;
  voice: MaleVoiceId;
  provider?: 'azure_official' | 'azure_edge_open' | 'google_cloud_tts';
  azureVoice?: string;
}

export const ARROW_ROLE_COLORS: Record<TrungArrowRole, string> = {
  best: '#34D399',
  plan: '#4092FF',
  threat: '#E0B354',
  blunder: '#F06A6A',
};

export function toBoardArrows(arrows: TrungArrow[] | undefined): BoardArrow[] {
  if (!arrows || arrows.length === 0) return [];
  return arrows.map((a) => ({
    from: a.from,
    to: a.to,
    color: ARROW_ROLE_COLORS[a.role] ?? '#4092FF',
  }));
}

export interface TrungHealthStatus {
  coachTrungAvailable: boolean;
  coachTtsAvailable: boolean;
  coachTtsProvider?: 'azure_official' | 'azure_edge_open';
  coachTtsVoice?: string;
  geminiCreditsDepleted: boolean;
  staticHost?: boolean;
}

export function getApiBaseUrl(): string {
  const raw = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(raw) ? raw : '';
}

export function apiUrl(path: string): string {
  const base = getApiBaseUrl();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${normalized}` : normalized;
}

export function isKnownStaticHost(): boolean {
  if (typeof window === 'undefined') return false;
  if (getApiBaseUrl()) return false;
  return /(?:^|\.)github\.io$/i.test(window.location.hostname) || import.meta.env.BASE_URL !== '/';
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

export async function fetchTrungHealth(): Promise<TrungHealthStatus> {
  if (isKnownStaticHost()) {
    return {
      coachTrungAvailable: false,
      coachTtsAvailable: false,
      geminiCreditsDepleted: false,
      staticHost: true,
    };
  }
  try {
    const res = await fetch(apiUrl('/api/health'));
    if (!res.ok || !isJsonResponse(res)) {
      return {
        coachTrungAvailable: false,
        coachTtsAvailable: false,
        geminiCreditsDepleted: false,
        staticHost: true,
      };
    }
    const data = (await res.json()) as Partial<TrungHealthStatus> & { service?: string };
    if (data.service !== 'chesshard-server') {
      return {
        coachTrungAvailable: false,
        coachTtsAvailable: false,
        geminiCreditsDepleted: false,
        staticHost: true,
      };
    }
    return {
      coachTrungAvailable: Boolean(data.coachTrungAvailable),
      coachTtsAvailable: Boolean(data.coachTtsAvailable),
      coachTtsProvider: data.coachTtsProvider,
      coachTtsVoice: data.coachTtsVoice,
      geminiCreditsDepleted: Boolean(data.geminiCreditsDepleted),
      staticHost: false,
    };
  } catch {
    return {
      coachTrungAvailable: false,
      coachTtsAvailable: false,
      geminiCreditsDepleted: false,
      staticHost: true,
    };
  }
}

export async function requestTrungChat(payload: {
  mode: TrungMode;
  fen: string;
  userMessage?: string;
  retry?: boolean;
  lastMove?: { san: string; uci: string; color: PieceColor; moveNumber: number };
  evalScore?: EngineScore;
  bestMove?: { san: string; uci: string };
  pv?: string[];
  cpLoss?: number;
  classification?: string;
  lessonContext?: { title: string; goal: string; stepInstruction: string };
  history?: Array<{ role: 'user' | 'coach'; text: string }>;
}): Promise<TrungChatResponse> {
  if (isKnownStaticHost()) {
    throw new TrungApiError('Chế độ web tĩnh — đang dùng Stockfish 19 cục bộ.', 'STATIC_HOST');
  }

  let res: Response;
  try {
    res = await fetch(apiUrl('/api/coach/trung/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new TrungApiError('Chế độ web tĩnh — đang dùng Stockfish 19 cục bộ.', 'STATIC_HOST');
  }

  if (res.status === 404 || res.status === 405 || !isJsonResponse(res)) {
    throw new TrungApiError('Chế độ web tĩnh — đang dùng Stockfish 19 cục bộ.', 'STATIC_HOST');
  }

  const data = (await res.json().catch(() => ({}))) as Partial<TrungChatResponse> & {
    ok?: boolean;
    code?: string;
    error?: string;
  };
  if (!res.ok || data.ok === false) {
    if (!data.error && !data.code) {
      throw new TrungApiError('Chế độ web tĩnh — đang dùng Stockfish 19 cục bộ.', 'STATIC_HOST');
    }
    throw new TrungApiError(
      data.error || 'Chưa nhận được phản hồi AI — đang dùng Stockfish 19 cục bộ.',
      data.code || (res.status === 402 ? 'CREDITS_DEPLETED' : 'UPSTREAM_ERROR'),
    );
  }
  if (!data.reply) {
    throw new TrungApiError('Chưa nhận được phản hồi AI — đang dùng Stockfish 19 cục bộ.', 'STATIC_HOST');
  }
  return {
    reply: data.reply,
    arrows: Array.isArray(data.arrows) ? data.arrows : [],
    source: 'gemini',
  };
}

export async function requestTrungTts(
  payload: { text: string; voice?: MaleVoiceId; retry?: boolean },
  signal?: AbortSignal,
): Promise<TrungTtsResponse> {
  if (isKnownStaticHost()) {
    throw new TrungApiError(
      'Giọng nói Microsoft Azure AI Speech cần kết nối qua máy chủ ChessHard.',
      'STATIC_HOST',
    );
  }

  let res: Response;
  try {
    res = await fetch(apiUrl('/api/coach/trung/tts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new TrungApiError(
      'Không kết nối được máy chủ giọng nói Microsoft Azure AI Speech.',
      'STATIC_HOST',
    );
  }

  if (res.status === 404 || res.status === 405 || !isJsonResponse(res)) {
    throw new TrungApiError(
      'Giọng nói Microsoft Azure AI Speech cần kết nối qua máy chủ ChessHard.',
      'STATIC_HOST',
    );
  }

  const data = (await res.json().catch(() => ({}))) as Partial<TrungTtsResponse> & {
    ok?: boolean;
    code?: string;
    error?: string;
  };
  if (!res.ok || data.ok === false) {
    if (!data.error && !data.code) {
      throw new TrungApiError(
        'Chưa tạo được giọng nói Microsoft Azure AI Speech. Vui lòng thử lại.',
        'AZURE_TTS_ERROR',
      );
    }
    throw new TrungApiError(
      data.error || 'Chưa tạo được giọng nói Microsoft Azure AI Speech. Vui lòng thử lại.',
      data.code || 'AZURE_TTS_ERROR',
    );
  }
  if (!data.audioBase64) {
    throw new TrungApiError(
      'Chưa nhận được âm thanh từ Microsoft Azure AI Speech.',
      'AZURE_TTS_ERROR',
    );
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || 'audio/mpeg',
    voice: (data.voice as MaleVoiceId) || 'Charon',
    provider: data.provider,
    azureVoice: data.azureVoice,
  };
}

export function uciToSanSafe(fen: string, uci: string, ChessCtor: typeof import('chess.js').Chess): string {
  try {
    const chess = new ChessCtor(fen);
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    const mv = chess.move({ from, to, promotion });
    return mv ? mv.san : uci;
  } catch {
    return uci;
  }
}
