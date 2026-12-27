import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

/** The contract asks for at least one ball every 3 seconds. */
export const MAX_BALL_INTERVAL_MS = 3000;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(root, '.env'), quiet: true });

const flag = (fallback) =>
  z.enum(['true', 'false']).default(fallback ? 'true' : 'false').transform((v) => v === 'true');
/** Hosting dashboards and .env files often leave optional values as "". */
const optional = z.string().optional().transform((v) => v || undefined);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  REDIS_PREFIX: z.string().default('krikbuzz'),
  CORS_ORIGIN: z.string().default('http://localhost:5173').transform((v) => v.split(',').map((o) => o.trim())),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Open live connections per address on each server. High, because a whole ground can share one. */
  WS_MAX_PER_IP: z.coerce.number().int().min(1).default(200),
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(11),
  AUTH_ATTEMPTS_PER_MINUTE: z.coerce.number().int().default(100),
  BALL_INTERVAL_MS: z.coerce.number().int().min(100).max(MAX_BALL_INTERVAL_MS).default(2500),
  ENGINE_ENABLED: flag(true),
  WORKER_INLINE: flag(true),
  GEMINI_API_KEY: optional,
  GEMINI_BASE_URL: optional,
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  GEMINI_COMMENTARY_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().default(8000),
  /** Used only when Gemini fails or has no key. */
  OPENROUTER_API_KEY: optional,
  OPENROUTER_MODEL: z.string().default('google/gemini-3.5-flash-lite'),
  OPENROUTER_BASE_URL: z.string().default('https://openrouter.ai/api/v1'),
  COMMENTARY_AI_RPM: z.coerce.number().int().min(0).default(30),
  MODERATION_REQUIRED: flag(true),
  /** Where the web app is served, for links sent by email. Defaults to the first CORS origin. */
  APP_URL: optional,
  VAPID_PUBLIC_KEY: optional,
  VAPID_PRIVATE_KEY: optional,
  VAPID_SUBJECT: z.string().default('mailto:admin@example.com'),
  RESEND_API_KEY: optional,
  MAIL_FROM: optional,
  MAIL_API_URL: z.string().default('https://api.resend.com/emails'),
  GOOGLE_CLIENT_ID: optional,
  APPLE_CLIENT_ID: optional,
  GOOGLE_JWKS_URL: z.string().default('https://www.googleapis.com/oauth2/v3/certs'),
  APPLE_JWKS_URL: z.string().default('https://appleid.apple.com/auth/keys'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid configuration. Check your .env file.\n${problems}`);
}

export const config = { ...parsed.data, root };
