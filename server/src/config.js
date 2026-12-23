import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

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
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(11),
  AUTH_ATTEMPTS_PER_MINUTE: z.coerce.number().int().default(100),
  BALL_INTERVAL_MS: z.coerce.number().int().min(100).max(3000).default(2500),
  ENGINE_ENABLED: flag(true),
  WORKER_INLINE: flag(true),
  GEMINI_API_KEY: optional,
  GEMINI_BASE_URL: optional,
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  GEMINI_COMMENTARY_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().default(8000),
  COMMENTARY_AI_RPM: z.coerce.number().int().min(0).default(30),
  MODERATION_REQUIRED: flag(true),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid configuration. Check your .env file.\n${problems}`);
}

export const config = { ...parsed.data, root };
