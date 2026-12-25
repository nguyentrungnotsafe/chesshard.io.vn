import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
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

const app = express();
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'chesshard-server',
    geminiCoachAvailable: Boolean(ai),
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
  const ctx = req.body as Partial<CoachContext> | undefined;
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

  const safeCtx = ctx as CoachContext;
  const ruleExplanation = generateRuleBasedVietnameseExplanation(safeCtx);

  if (!ai) {
    res.json({ explanation: ruleExplanation, source: 'rule' });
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
    console.warn('Gemini coach fallback to rule-based:', err instanceof Error ? err.message : String(err));
    res.json({ explanation: ruleExplanation, source: 'rule' });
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
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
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
