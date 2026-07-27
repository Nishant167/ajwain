import 'dotenv/config'; // load server/.env into process.env before anything reads it
import './lib/env.js'; // validated first: exits the process if config is missing/unsafe
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { db } from './db.js';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';
import { authRouter } from './routes/auth.js';
import { accountRouter } from './routes/account.js';
import { insightsRouter } from './routes/insights.js';
import { issuesRouter } from './routes/issues.js';
import { reviewsRouter } from './routes/reviews.js';
import { settingsRouter } from './routes/settings.js';
import { subjectsRouter } from './routes/subjects.js';
import { worklogRouter } from './routes/worklog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = env.PORT;
const startedAt = Date.now();
const VERSION = process.env.npm_package_version ?? '1.0.0';

// Render behind a proxy (Render, Fly, nginx, etc) needs this for req.ip and
// the rate limiter to see the real client address instead of the proxy's.
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    hsts: env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  })
);

app.use(
  cors({
    origin: env.CORS_ORIGINS,
    credentials: true,
  })
);

// Attach a request id to every request, echo it back, and log request/response
// pairs as structured JSON. Errors below reuse the same id so a user-visible
// error can be matched to the exact log line that explains it.
app.use((req: Request, res: Response, next: NextFunction) => {
  const id = (req.headers['x-request-id'] as string) || crypto.randomUUID();
  res.setHeader('X-Request-Id', id);
  (req as Request & { id?: string }).id = id;
  next();
});
app.use(
  pinoHttp({
    logger,
    genReqId: (req) => (req as Request & { id?: string }).id,
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
  })
);

app.use(express.json({ limit: '1mb' }));

// General ceiling on the whole API so no single client can hammer the server.
// NOTE: this is IP-based, so it collectively caps everyone behind the same
// NAT/shared Wi-Fi (a real scenario for students on a school network). 2000/15min
// (~2.2 req/sec sustained) comfortably covers a real session's bursts (a page
// load alone fires 5-6 concurrent requests) while still bounding worst-case load.
// The auth-specific limiter below is the one actually defending against abuse.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 2000,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Tighter limit specifically on auth: these are the endpoints worth
// protecting against credential stuffing / registration spam. Per-account
// lockout (see lib/loginProtection.ts) handles the "one account, many IPs"
// case that a plain IP-based limiter can't.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again later.' },
});
app.use(['/api/auth', '/api/v1/auth'], authLimiter);

function memoryUsageMb() {
  const m = process.memoryUsage();
  return { rss: Math.round(m.rss / 1e6), heapUsed: Math.round(m.heapUsed / 1e6), heapTotal: Math.round(m.heapTotal / 1e6) };
}

app.get('/api/health', (_req, res) => {
  const checks: Record<string, { ok: boolean; detail?: string }> = {};

  try {
    db.prepare('SELECT 1').get();
    checks.database = { ok: true };
  } catch (err) {
    checks.database = { ok: false, detail: (err as Error).message };
  }

  try {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'")
      .get();
    checks.migrations = { ok: Boolean(tables) };
  } catch (err) {
    checks.migrations = { ok: false, detail: (err as Error).message };
  }

  checks.configuration = { ok: true }; // env.ts already refused to boot otherwise

  const allOk = Object.values(checks).every((c) => c.ok);
  res.status(allOk ? 200 : 503).json({
    status: allOk ? 'ok' : 'degraded',
    version: VERSION,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    memoryMb: memoryUsageMb(),
    checks,
  });
});

// v1 is the canonical mount point going forward. The unversioned /api alias
// is kept so existing frontend builds and bookmarked API calls don't break;
// remove it once nothing depends on it.
const v1 = express.Router();
v1.use('/auth', authRouter);
v1.use('/account', accountRouter);
v1.use('/issues', issuesRouter);
v1.use('/insights', insightsRouter);
v1.use('/reviews', reviewsRouter);
v1.use('/worklog', worklogRouter);
v1.use('/settings', settingsRouter);
v1.use('/subjects', subjectsRouter);

app.use('/api/v1', v1);
app.use('/api', v1);

// Serve the built web app from the same service so a single free host can run
// the whole thing with no cross-origin config. Only present after `npm run
// build` has produced web/dist; in local dev the Vite dev server (port 5173)
// serves the frontend instead and proxies /api to this server, so this block
// is simply skipped.
const clientDist = path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((_req, res) => res.status(404).json({ error: 'That endpoint does not exist.' }));

app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  const requestId = (req as Request & { id?: string }).id;
  logger.error({ err, requestId }, 'unhandled request error');
  res.status(500).json({ error: 'Something went wrong on our side.', requestId });
});

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'unhandled promise rejection');
});
process.on('uncaughtException', (err) => {
  logger.error({ err }, 'uncaught exception');
  // A process that got here is in an unknown state; exit and let the process
  // manager (systemd, pm2, Docker) restart it rather than limping on.
  process.exit(1);
});

app.listen(PORT, () => {
  logger.info({ port: PORT, env: env.NODE_ENV }, `ajwa-in API listening on http://localhost:${PORT}`);
});
