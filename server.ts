import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { calculateEloUpdate } from './src/utils/elo.js';
import { generateRuleBasedVietnameseExplanation, type CoachContext } from './src/utils/coach.js';
import { formatScore } from './src/utils/analysis.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || '';
const ai =
  geminiApiKey && geminiApiKey !== 'MY_GEMINI_API_KEY'
    ? new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : null;

// Dedicated v1beta client for Gemini 3.8 TTS (speech_metadata & speech_config require v1beta).
const audioAi =
  geminiApiKey && geminiApiKey !== 'MY_GEMINI_API_KEY'
    ? new GoogleGenAI({
        apiKey: geminiApiKey,
        apiVersion: 'v1beta',
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : null;

// Optional official Microsoft Azure AI Speech REST credentials (keeps open-source Edge Neural TTS active if unset)
const azureSpeechKey = process.env.AZURE_SPEECH_KEY?.trim() || '';
const azureSpeechRegion = process.env.AZURE_SPEECH_REGION?.trim() || '';
const hasAzureOfficial = Boolean(azureSpeechKey && azureSpeechRegion);
const AZURE_VOICE_NAME = 'vi-VN-NamMinhNeural';

// Optional Google Cloud Text-to-Speech fallback (used only if Azure Speech fails)
const googleTtsApiKey = process.env.GOOGLE_TTS_API_KEY?.trim() || '';
const hasGoogleCloudTts = Boolean(googleTtsApiKey);
const GOOGLE_TTS_VOICE_NAME = 'vi-VN-Wavenet-B';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://nguyentrungnotsafe.github.io',
  'https://chesshard.io.vn',
  'https://www.chesshard.io.vn',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

const extraAllowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter((s) => /^https?:\/\//i.test(s));

const ALLOWED_ORIGINS = new Set([...DEFAULT_ALLOWED_ORIGINS, ...extraAllowedOrigins]);

const AZURE_VOICE_PRESETS: Record<string, { pitch: string; rate: string; gPitch: number; gRate: number }> = {
  Charon: { pitch: '-4Hz', rate: '+0%', gPitch: -1.5, gRate: 1.0 },
  Fenrir: { pitch: '-8Hz', rate: '-4%', gPitch: -3.0, gRate: 0.96 },
  Puck: { pitch: '+4Hz', rate: '+4%', gPitch: 1.2, gRate: 1.04 },
};

const SQUARE_RE = /^[a-h][1-8]$/;
const ALLOWED_MALE_VOICES = new Set(['Charon', 'Fenrir', 'Puck']);
const ALLOWED_ARROW_ROLES = new Set(['best', 'threat', 'plan', 'blunder']);

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildAzureSsml(text: string, presetKey: string, useProsody: boolean): string {
  const escaped = escapeXml(text);
  const preset = AZURE_VOICE_PRESETS[presetKey] ?? AZURE_VOICE_PRESETS.Charon;
  const inner = useProsody
    ? `<prosody pitch="${preset.pitch}" rate="${preset.rate}" volume="+0%">${escaped}</prosody>`
    : escaped;
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="vi-VN"><voice name="${AZURE_VOICE_NAME}">${inner}</voice></speak>`;
}

const azureTtsCache = new Map<string, Buffer>();
const AZURE_CACHE_MAX = 80;
let edgeTtsQueue: Promise<unknown> = Promise.resolve();

function getCachedAzureAudio(key: string): Buffer | undefined {
  const hit = azureTtsCache.get(key);
  if (!hit) return undefined;
  // Refresh LRU order
  azureTtsCache.delete(key);
  azureTtsCache.set(key, hit);
  return hit;
}

function setCachedAzureAudio(key: string, buf: Buffer): void {
  if (azureTtsCache.size >= AZURE_CACHE_MAX) {
    const oldest = azureTtsCache.keys().next().value;
    if (oldest) azureTtsCache.delete(oldest);
  }
  azureTtsCache.set(key, buf);
}

async function synthesizeWithAzureOfficial(text: string, presetKey: string): Promise<Buffer> {
  const region = azureSpeechRegion.replace(/[^a-zA-Z0-9-]/g, '');
  const endpoint = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const ssml = buildAzureSsml(text, presetKey, true);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': azureSpeechKey,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'ChessHardServer',
    },
    body: ssml,
  });
  if (!res.ok) {
    throw new Error(`Azure Speech HTTP ${res.status}`);
  }
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

function enqueueEdgeTts<T>(task: () => Promise<T>): Promise<T> {
  const run = edgeTtsQueue.then(task, task);
  edgeTtsQueue = run.catch(() => undefined);
  return run;
}

async function synthesizeWithEdgeOpenOnce(text: string, presetKey: string, useProsody: boolean): Promise<Buffer> {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 8000, synthesisTimeoutMs: 12000 });
  try {
    await tts.setMetadata(AZURE_VOICE_NAME, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const ssml = buildAzureSsml(text, presetKey, useProsody);
    const { audioStream } = tts.rawToStream(ssml);
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Azure Edge TTS timeout')), 12000);
      audioStream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      audioStream.on('end', () => {
        clearTimeout(timer);
        resolve();
      });
      audioStream.on('error', (err: Error) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    const out = Buffer.concat(chunks);
    if (out.length < 256) {
      throw new Error('Empty audio stream received from Azure Edge TTS');
    }
    return out;
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

async function synthesizeWithAzureEdgeOpen(text: string, presetKey: string): Promise<Buffer> {
  return enqueueEdgeTts(async () => {
    let lastErr: unknown;
    // Try prosody-tuned voice first, then fall back cleanly to default voice prosody on transient disconnects
    const attempts: Array<{ useProsody: boolean; delayMs: number }> = [
      { useProsody: true, delayMs: 0 },
      { useProsody: true, delayMs: 300 },
      { useProsody: false, delayMs: 500 },
    ];
    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await new Promise((r) => setTimeout(r, attempt.delayMs));
      }
      try {
        return await synthesizeWithEdgeOpenOnce(text, presetKey, attempt.useProsody);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Azure Edge TTS unavailable');
  });
}

async function synthesizeWithGoogleCloudTts(text: string, presetKey: string): Promise<Buffer> {
  const preset = AZURE_VOICE_PRESETS[presetKey] ?? AZURE_VOICE_PRESETS.Charon;
  const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': googleTtsApiKey,
    },
    body: JSON.stringify({
      input: { text },
      voice: {
        languageCode: 'vi-VN',
        name: GOOGLE_TTS_VOICE_NAME,
        ssmlGender: 'MALE',
      },
      audioConfig: {
        audioEncoding: 'MP3',
        speakingRate: preset.gRate,
        pitch: preset.gPitch,
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Google Cloud TTS HTTP ${res.status}`);
  }
  const data = (await res.json()) as { audioContent?: string };
  if (!data.audioContent) {
    throw new Error('Google Cloud TTS returned empty audioContent');
  }
  return Buffer.from(data.audioContent, 'base64');
}

type ApiErrorCode = 'CREDITS_DEPLETED' | 'RATE_LIMITED' | 'AUTH_ERROR' | 'NOT_FOUND' | 'UPSTREAM_ERROR';

let geminiCreditsCooldownUntil = 0;

function extractApiErrorStatus(err: unknown): { status: number; code: ApiErrorCode; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/402|prepayment credits|billing/i.test(raw)) {
    return {
      status: 402,
      code: 'CREDITS_DEPLETED',
      message: 'Tín dụng Gemini API đã hết (402). Đang dùng chế độ dự phòng cục bộ — bạn có thể nạp thêm trong Settings > Secrets để bật giọng Gemini.',
    };
  }
  if (/429|RESOURCE_EXHAUSTED/i.test(raw)) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Đã chạm giới hạn hạn mức Gemini API (429). Vui lòng thử lại sau hoặc kiểm tra gói API trong Settings > Secrets.',
    };
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
    return {
      status: 403,
      code: 'AUTH_ERROR',
      message: 'Khóa Gemini API không hợp lệ hoặc thiếu quyền (403). Vui lòng kiểm tra Settings > Secrets.',
    };
  }
  if (/404|NOT_FOUND/i.test(raw)) {
    return {
      status: 502,
      code: 'NOT_FOUND',
      message: 'Không tìm thấy mô hình Gemini được yêu cầu trên máy chủ.',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'Dịch vụ AI tạm thời gián đoạn. Vui lòng thử lại sau giây lát.',
  };
}

function recordGeminiCreditsDepleted(): void {
  const alreadyCoolingDown = Date.now() < geminiCreditsCooldownUntil;
  geminiCreditsCooldownUntil = Date.now() + 5 * 60_000;
  if (!alreadyCoolingDown) {
    console.warn('Gemini API billing cooldown active (402 prepayment credits depleted). Serving honest fallback state for 5m.');
  }
}

const CREDITS_DEPLETED_MSG =
  'Tín dụng Gemini API đã hết (402). Đang dùng chế độ dự phòng cục bộ — bạn có thể nạp thêm trong Settings > Secrets để bật giọng Gemini.';

const app = express();
app.use(express.json({ limit: '1mb' }));

// Strict CORS allowlist so GitHub Pages, iOS WebClip, Android APK, and Windows EXE can reach Cloud Run APIs safely
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && ALLOWED_ORIGINS.has(origin.replace(/\/+$/, ''))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'chesshard-server',
    geminiCoachAvailable: Boolean(ai),
    coachTrungAvailable: Boolean(ai),
    coachTtsAvailable: true,
    coachTtsProvider: hasAzureOfficial ? 'azure_official' : 'azure_edge_open',
    coachTtsVoice: AZURE_VOICE_NAME,
    googleCloudTtsBackupAvailable: hasGoogleCloudTts,
    geminiCreditsDepleted: Date.now() < geminiCreditsCooldownUntil,
  });
});

// Server-side competitive ELO calculation endpoint
app.post('/api/elo/calculate', (req, res) => {
  const { ratingA, ratingB, rankedGamesA, rankedGamesB, scoreA } = req.body ?? {};
  if (
    typeof ratingA !== 'number' ||
    typeof ratingB !== 'number' ||
    typeof rankedGamesA !== 'number' ||
    typeof rankedGamesB !== 'number' ||
    ![0, 0.5, 1].includes(scoreA)
  ) {
    res.status(400).json({ error: 'Dữ liệu tính ELO không hợp lệ.' });
    return;
  }

  if (ratingA < 100 || ratingA > 4000 || ratingB < 100 || ratingB > 4000) {
    res.status(400).json({ error: 'ELO nằm ngoài phạm vi hợp lệ.' });
    return;
  }

  const result = calculateEloUpdate({
    ratingA,
    ratingB,
    rankedGamesA: Math.max(0, Math.floor(rankedGamesA)),
    rankedGamesB: Math.max(0, Math.floor(rankedGamesB)),
    scoreA,
  });

  res.json(result);
});

// Grounded Vietnamese AI Chess Coach endpoint (Gemini Interactions API + verified Stockfish fallback)
app.post('/api/coach', async (req, res) => {
  const ctx = req.body as (Partial<CoachContext> & { retry?: boolean }) | undefined;
  if (
    !ctx ||
    typeof ctx.moveNumber !== 'number' ||
    (ctx.color !== 'w' && ctx.color !== 'b') ||
    typeof ctx.san !== 'string' ||
    typeof ctx.uci !== 'string' ||
    typeof ctx.bestMoveSan !== 'string' ||
    typeof ctx.bestMoveUci !== 'string' ||
    typeof ctx.fenBefore !== 'string' ||
    typeof ctx.fenAfter !== 'string' ||
    !ctx.evalBefore ||
    !ctx.evalAfter ||
    typeof ctx.cpLoss !== 'number' ||
    typeof ctx.classification !== 'string'
  ) {
    res.status(400).json({ error: 'Thiếu dữ liệu phân tích từ Stockfish.' });
    return;
  }

  if (ctx.retry) {
    geminiCreditsCooldownUntil = 0;
  }

  const safeCtx = ctx as CoachContext;
  const ruleExplanation = generateRuleBasedVietnameseExplanation(safeCtx);

  if (!ai) {
    res.json({ explanation: ruleExplanation, source: 'rule', code: 'AUTH_ERROR', creditsDepleted: false });
    return;
  }

  if (Date.now() < geminiCreditsCooldownUntil) {
    res.json({
      explanation: ruleExplanation,
      source: 'rule',
      code: 'CREDITS_DEPLETED',
      creditsDepleted: true,
    });
    return;
  }

  try {
    const prompt = [
      'Bạn là huấn luyện viên cờ vua ChessHard AI Coach.',
      'Hãy viết MỘT nhận xét ngắn gọn (1-2 câu) bằng tiếng Việt tự nhiên, súc tích, chính xác.',
      'CHỈ sử dụng dữ liệu Stockfish đã xác minh dưới đây; TUYỆT ĐỐI KHÔNG tự bịa nước chiếu hết hoặc chiến thuật không có trong dữ liệu:',
      `- Nước đi số: ${safeCtx.moveNumber} (${safeCtx.color === 'w' ? 'Trắng' : 'Đen'})`,
      `- Nước đã đi: ${safeCtx.san} (${safeCtx.uci})`,
      `- Nước mạnh nhất theo Stockfish: ${safeCtx.bestMoveSan} (${safeCtx.bestMoveUci})`,
      `- Đánh giá trước nước đi: ${formatScore(safeCtx.evalBefore)}`,
      `- Đánh giá sau nước đi: ${formatScore(safeCtx.evalAfter)}`,
      `- Mất điểm centipawn: ${safeCtx.cpLoss}`,
      `- Phân loại: ${safeCtx.classification}`,
      safeCtx.openingName ? `- Khai cuộc: ${safeCtx.openingName}` : '',
      `- FEN trước: ${safeCtx.fenBefore}`,
      `- FEN sau: ${safeCtx.fenAfter}`,
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'Trả lời đúng 1-2 câu tiếng Việt rõ ràng, dễ hiểu cho người chơi cờ vua. Không dùng markdown, không liệt kê gạch đầu dòng.',
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (text) {
      res.json({ explanation: text, source: 'gemini' });
      return;
    }
    res.json({ explanation: ruleExplanation, source: 'rule' });
  } catch (err) {
    const mapped = extractApiErrorStatus(err);
    if (mapped.code === 'CREDITS_DEPLETED') {
      recordGeminiCreditsDepleted();
      res.json({
        explanation: ruleExplanation,
        source: 'rule',
        code: 'CREDITS_DEPLETED',
        creditsDepleted: true,
      });
      return;
    }
    console.warn('Gemini coach fallback to rule-based:', err instanceof Error ? err.message : String(err));
    res.json({ explanation: ruleExplanation, source: 'rule', code: mapped.code });
  }
});

// Coach Trung — Warm, encouraging Vietnamese chess mentor chat + tactical arrows
app.post('/api/coach/trung/chat', async (req, res) => {
  const body = req.body as {
    mode?: 'play' | 'lesson' | 'analyze';
    fen?: string;
    userMessage?: string;
    retry?: boolean;
    lastMove?: { san?: string; uci?: string; color?: 'w' | 'b'; moveNumber?: number };
    evalScore?: { type: 'cp' | 'mate'; value: number };
    bestMove?: { san?: string; uci?: string };
    pv?: string[];
    cpLoss?: number;
    classification?: string;
    lessonContext?: { title?: string; goal?: string; stepInstruction?: string };
    history?: Array<{ role?: string; text?: string }>;
  };

  if (!body || typeof body.fen !== 'string' || body.fen.trim().length < 10 || body.fen.length > 140) {
    res.status(400).json({ error: 'Thiếu thế cờ FEN hợp lệ.' });
    return;
  }

  if (body.retry) {
    geminiCreditsCooldownUntil = 0;
  }

  if (!ai) {
    res.json({
      ok: false,
      code: 'AUTH_ERROR',
      error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Bạn vẫn có thể xem phân tích cục bộ từ Stockfish 19.',
    });
    return;
  }

  if (Date.now() < geminiCreditsCooldownUntil) {
    res.json({
      ok: false,
      code: 'CREDITS_DEPLETED',
      error: CREDITS_DEPLETED_MSG,
    });
    return;
  }

  const mode = body.mode === 'lesson' || body.mode === 'analyze' ? body.mode : 'play';
  const userMessage = typeof body.userMessage === 'string' ? body.userMessage.trim().slice(0, 400) : '';
  const historySlice = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .filter((h) => (h?.role === 'user' || h?.role === 'coach') && typeof h?.text === 'string')
        .map((h) => `${h.role === 'user' ? 'Học viên' : 'HLV Trung'}: ${h.text!.slice(0, 260)}`)
    : [];

  const evalSummary =
    body.evalScore && (body.evalScore.type === 'cp' || body.evalScore.type === 'mate') && typeof body.evalScore.value === 'number'
      ? formatScore(body.evalScore)
      : 'Chưa có đánh giá sâu';

  const contextLines = [
    `Chế độ: ${mode === 'play' ? 'Đấu cờ cùng học viên' : mode === 'lesson' ? 'Giảng bài học tương tác' : 'Phân tích ván cờ'}`,
    `Thế cờ hiện tại (FEN): ${body.fen.trim()}`,
    `Đánh giá từ Stockfish 19 (góc nhìn Trắng): ${evalSummary}`,
    body.lastMove?.san
      ? `Nước vừa đi: #${body.lastMove.moveNumber ?? '?'} ${body.lastMove.color === 'b' ? 'Đen' : 'Trắng'} đi ${body.lastMove.san} (${body.lastMove.uci ?? ''})`
      : '',
    body.bestMove?.san
      ? `Nước mạnh nhất Stockfish đề xuất: ${body.bestMove.san} (${body.bestMove.uci ?? ''})`
      : '',
    Array.isArray(body.pv) && body.pv.length > 0 ? `Chuỗi nước chính (PV): ${body.pv.slice(0, 5).join(' ')}` : '',
    typeof body.cpLoss === 'number' ? `Mất điểm centipawn: ${Math.round(body.cpLoss)}` : '',
    typeof body.classification === 'string' ? `Phân loại: ${body.classification}` : '',
    body.lessonContext?.title ? `Bài học: ${body.lessonContext.title}` : '',
    body.lessonContext?.goal ? `Mục tiêu bài học: ${body.lessonContext.goal}` : '',
    body.lessonContext?.stepInstruction ? `Hướng dẫn bước này: ${body.lessonContext.stepInstruction}` : '',
    historySlice.length > 0 ? `Lịch sử trò chuyện gần đây:\n${historySlice.join('\n')}` : '',
    userMessage
      ? `Câu hỏi của học viên: "${userMessage}"`
      : 'Hãy đưa ra một nhận xét ngắn gọn, ấm áp, khích lệ cho thế cờ hoặc nước đi vừa rồi.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: contextLines,
      system_instruction: [
        'Bạn là Trung — huấn luyện viên cờ vua nam người Việt ngoài 30 tuổi, giọng ấm áp, điềm tĩnh, khích lệ học viên.',
        'Xưng hô "mình" hoặc "anh Trung" và gọi người học là "bạn".',
        'Trả lời ngắn gọn 2–3 câu tiếng Việt tự nhiên, rõ ràng để phù hợp đọc thành tiếng (không dùng markdown, không ký hiệu **, không gạch đầu dòng, không emoji).',
        'CHỈ dựa vào dữ liệu Stockfish 19 được cung cấp; tuyệt đối KHÔNG tự bịa nước chiếu hết hoặc chiến thuật không có trong dữ liệu.',
        'Nếu hữu ích, gợi ý 1–2 mũi tên trực quan trên bàn cờ bằng tọa độ ô chuẩn (a1–h8), ưu tiên nước mạnh nhất của Stockfish (role "best") hoặc hướng kế hoạch/đe dọa (role "plan", "threat", "blunder").',
      ].join(' '),
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: {
              type: 'string',
              description: 'Lời nhận xét hoặc giải đáp tiếng Việt tự nhiên, ấm áp, 2-3 câu, sẵn sàng để đọc thành tiếng.',
            },
            arrows: {
              type: 'array',
              description: 'Tối đa 2 mũi tên chỉ dẫn trên bàn cờ với ô từ a1 đến h8.',
              items: {
                type: 'object',
                properties: {
                  from: { type: 'string' },
                  to: { type: 'string' },
                  role: { type: 'string', enum: ['best', 'threat', 'plan', 'blunder'] },
                },
                required: ['from', 'to', 'role'],
              },
            },
          },
          required: ['reply', 'arrows'],
        },
      },
      store: false,
    });

    const rawJson = interaction.output_text?.trim();
    if (!rawJson) {
      res.status(502).json({ error: 'HLV Trung chưa trả về phản hồi. Bạn thử hỏi lại nhé.' });
      return;
    }

    const parsed = JSON.parse(rawJson) as {
      reply?: string;
      arrows?: Array<{ from?: string; to?: string; role?: string }>;
    };

    const reply = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    if (!reply) {
      res.status(502).json({ error: 'Phản hồi từ HLV Trung trống. Bạn vui lòng thử lại.' });
      return;
    }

    const arrows = Array.isArray(parsed.arrows)
      ? parsed.arrows
          .filter(
            (a) =>
              typeof a?.from === 'string' &&
              typeof a?.to === 'string' &&
              SQUARE_RE.test(a.from) &&
              SQUARE_RE.test(a.to) &&
              a.from !== a.to,
          )
          .slice(0, 3)
          .map((a) => ({
            from: a.from!,
            to: a.to!,
            role: ALLOWED_ARROW_ROLES.has(a.role ?? '') ? (a.role as 'best' | 'threat' | 'plan' | 'blunder') : 'plan',
          }))
      : [];

    res.json({ ok: true, reply, arrows, source: 'gemini' });
  } catch (err) {
    const mapped = extractApiErrorStatus(err);
    if (mapped.code === 'CREDITS_DEPLETED') {
      recordGeminiCreditsDepleted();
      res.json({ ok: false, code: mapped.code, error: mapped.message });
      return;
    }
    console.warn('Coach Trung chat error:', err instanceof Error ? err.message : String(err));
    res.status(mapped.status).json({ ok: false, code: mapped.code, error: mapped.message });
  }
});

// Coach Trung — Vietnamese male neural voice via Microsoft Azure AI Speech (official REST or open-source msedge-tts)
app.post('/api/coach/trung/tts', async (req, res) => {
  const { text, voice } = (req.body ?? {}) as { text?: unknown; voice?: unknown };
  if (typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ ok: false, code: 'BAD_REQUEST', error: 'Thiếu nội dung văn bản để đọc.' });
    return;
  }

  const safeText = text
    .replace(/\*\*/g, '')
    .replace(/[`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);

  if (!safeText) {
    res.status(400).json({ ok: false, code: 'BAD_REQUEST', error: 'Nội dung văn bản không hợp lệ.' });
    return;
  }

  const selectedVoice = typeof voice === 'string' && ALLOWED_MALE_VOICES.has(voice) ? voice : 'Charon';
  const cacheKey = `${hasAzureOfficial ? 'official' : 'edge'}|${selectedVoice}|${safeText}`;
  const cached = getCachedAzureAudio(cacheKey);
  if (cached) {
    res.json({
      ok: true,
      audioBase64: cached.toString('base64'),
      mimeType: 'audio/mpeg',
      voice: selectedVoice,
      provider: hasAzureOfficial ? 'azure_official' : 'azure_edge_open',
      azureVoice: AZURE_VOICE_NAME,
      cached: true,
    });
    return;
  }

  try {
    const audioBuf = hasAzureOfficial
      ? await synthesizeWithAzureOfficial(safeText, selectedVoice)
      : await synthesizeWithAzureEdgeOpen(safeText, selectedVoice);

    setCachedAzureAudio(cacheKey, audioBuf);
    res.json({
      ok: true,
      audioBase64: audioBuf.toString('base64'),
      mimeType: 'audio/mpeg',
      voice: selectedVoice,
      provider: hasAzureOfficial ? 'azure_official' : 'azure_edge_open',
      azureVoice: AZURE_VOICE_NAME,
      cached: false,
    });
  } catch (azureErr) {
    console.warn('Coach Trung Azure Speech TTS error:', azureErr instanceof Error ? azureErr.message : String(azureErr));
    if (hasGoogleCloudTts) {
      try {
        const gKey = `google|${selectedVoice}|${safeText}`;
        const gCached = getCachedAzureAudio(gKey);
        const gBuf = gCached ?? (await synthesizeWithGoogleCloudTts(safeText, selectedVoice));
        if (!gCached) setCachedAzureAudio(gKey, gBuf);
        res.json({
          ok: true,
          audioBase64: gBuf.toString('base64'),
          mimeType: 'audio/mpeg',
          voice: selectedVoice,
          provider: 'google_cloud_tts',
          azureVoice: GOOGLE_TTS_VOICE_NAME,
          cached: Boolean(gCached),
        });
        return;
      } catch (googleErr) {
        console.warn('Coach Trung Google Cloud TTS fallback error:', googleErr instanceof Error ? googleErr.message : String(googleErr));
      }
    }
    res.status(502).json({
      ok: false,
      code: 'AZURE_TTS_ERROR',
      error: 'Không kết nối được giọng nói Microsoft Azure AI Speech. Vui lòng thử bấm Nghe lại.',
    });
  }
});

// Serve static engine & PWA assets cleanly with proper MIME types
app.use(
  '/engine',
  express.static(path.resolve(__dirname, 'public/engine'), {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.wasm')) {
        res.setHeader('Content-Type', 'application/wasm');
      } else if (filePath.endsWith('.js')) {
        res.setHeader('Content-Type', 'application/javascript');
      }
      res.setHeader('Cache-Control', 'public, max-age=604800');
    },
  }),
);

async function start() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    // Prevent Vite 8's client module from opening an unreachable ws://host:24678 socket
    // behind the preview proxy when HMR is disabled, while preserving updateStyle/createHotContext.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          next();
          return;
        }
        const safeCode = transformed.code
          .replace(
            /async connect\(handlers\)\s*\{\s*try\s*\{\s*await wsTransport\.connect\(handlers\);/,
            'async connect() { return; try { void 0;',
          )
          .replace(
            /async disconnect\(\)\s*\{\s*await wsTransport\.disconnect\(\);\s*\}/,
            'async disconnect() { return; }',
          )
          .replace(
            /send\(data\)\s*\{\s*wsTransport\.send\(data\);\s*\}/,
            'send() { return; }',
          );
        res.setHeader('Content-Type', 'application/javascript');
        res.send(safeCode);
      } catch {
        next();
      }
    });
    app.get('/ios/ChessHard.mobileconfig', (_req, res) => {
      res.setHeader('Content-Type', 'application/x-apple-aspen-config');
      res.setHeader('Content-Disposition', 'attachment; filename="ChessHard.mobileconfig"');
      res.sendFile(path.resolve(__dirname, 'public/ios/ChessHard.mobileconfig'));
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.toLowerCase().endsWith('.mobileconfig')) {
            res.setHeader('Content-Type', 'application/x-apple-aspen-config');
            res.setHeader('Content-Disposition', 'attachment; filename="ChessHard.mobileconfig"');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ChessHard server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start ChessHard server:', err);
  process.exit(1);
});
