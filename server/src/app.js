import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { ApiError } from './lib/errors.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { adminRouter } from './routes/admin.js';
import { apiNotFound, errorHandler } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';
import { matchesRouter } from './routes/matches.js';
import { pushRouter } from './routes/push.js';

const hasNul = (value) =>
  typeof value === 'string' ? value.includes('\0') : Boolean(value) && typeof value === 'object' && Object.values(value).some(hasNul);

export function createApp({ engines = new Map() } = {}) {
  const app = express();
  app.set('trust proxy', config.TRUST_PROXY);
  app.disable('x-powered-by');
  // Sign-in buttons load Google's and Apple's scripts, only when they are configured.
  const google = config.GOOGLE_CLIENT_ID ? ['https://accounts.google.com'] : [];
  const apple = config.APPLE_CLIENT_ID ? ['https://appleid.cdn-apple.com', 'https://appleid.apple.com'] : [];
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'script-src': ["'self'", ...google, ...apple],
        'frame-src': ["'self'", ...google, ...apple],
        'connect-src': ["'self'", ...google, ...apple],
      },
    },
    // Google's button is refused unless it can tell which site is asking.
    referrerPolicy: { policy: google.length ? 'strict-origin-when-cross-origin' : 'no-referrer' },
    crossOriginOpenerPolicy: { policy: google.length || apple.length ? 'same-origin-allow-popups' : 'same-origin' },
  }));

  const api = express.Router();
  api.use(cors({ origin: config.CORS_ORIGIN, exposedHeaders: ['Retry-After', 'X-Has-More'] }));
  api.use(express.json({ limit: '10kb' }));
  // PostgreSQL cannot store a NUL character, so turn it away here rather than failing later.
  api.use((req, res, next) => {
    if (req.url.includes('%00') || hasNul(req.body)) {
      throw new ApiError(400, 'BAD_REQUEST', 'The request contains characters that cannot be used.');
    }
    next();
  });
  api.get('/health', (req, res) => res.json({ status: 'ok' }));
  /** Checks dependencies, for load balancers. */
  api.get('/ready', async (req, res) => {
    const checks = await Promise.allSettled([prisma.$queryRaw`SELECT 1`, redis.ping()]);
    const [database, cache] = checks.map((c) => c.status === 'fulfilled');
    res.status(database && cache ? 200 : 503).json({ database, cache });
  });
  api.use('/auth', authRouter);
  api.use('/matches', matchesRouter(engines));
  api.use('/push', pushRouter);
  api.use('/admin', adminRouter);
  api.use(apiNotFound);
  app.use('/api', api);

  // In production the same process serves the built frontend.
  const dist = path.join(config.root, 'client/dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(dist, { index: false }));
    app.get('/{*path}', (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
