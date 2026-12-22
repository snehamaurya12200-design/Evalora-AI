import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  EvaluatorApiError,
  runComparisonEvaluation,
  runSingleEvaluation,
} from './server/evaluator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Lightweight per-IP rate limiting for AI endpoints
const rateMap = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;

function checkRateLimit(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const clientIp =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
      : undefined) ||
    req.socket.remoteAddress ||
    'local';
  const now = Date.now();
  const entry = rateMap.get(clientIp);

  if (!entry || now > entry.resetAt) {
    rateMap.set(clientIp, { count: 1, resetAt: now + RATE_WINDOW_MS });
    next();
    return;
  }

  if (entry.count >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Too many evaluation requests. Please wait a minute before trying again.',
    });
    return;
  }

  entry.count += 1;
  next();
}

// Security headers & strict body size cap
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '256kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/evaluate', checkRateLimit, async (req, res) => {
  try {
    const { result, validatedInput } = await runSingleEvaluation(req.body);
    res.json({ ok: true, input: validatedInput, evaluation: result });
  } catch (err) {
    if (err instanceof EvaluatorApiError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Unexpected /api/evaluate error:', err);
    res.status(500).json({ error: 'Internal evaluation error. Please try again.' });
  }
});

app.post('/api/compare', checkRateLimit, async (req, res) => {
  try {
    const { result, validatedInput } = await runComparisonEvaluation(req.body);
    res.json({ ok: true, input: validatedInput, comparison: result });
  } catch (err) {
    if (err instanceof EvaluatorApiError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('Unexpected /api/compare error:', err);
    res.status(500).json({ error: 'Internal comparison error. Please try again.' });
  }
});

// Reject unknown API paths cleanly instead of falling through to SPA HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Evalora AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Evalora AI server:', err);
  process.exit(1);
});
