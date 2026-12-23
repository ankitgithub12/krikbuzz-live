/** Tests use their own database and Redis database, never the development ones. */
export const TEST_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://krikbuzz:krikbuzz_local@127.0.0.1:5434/krikbuzz_test',
  REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6381/1',
  JWT_SECRET: 'test-only-secret-test-only-secret-test',
  BCRYPT_ROUNDS: '4',
  AUTH_ATTEMPTS_PER_MINUTE: '100000',
  GEMINI_API_KEY: 'test-key',
  GEMINI_MODEL: 'test-main',
  GEMINI_COMMENTARY_MODEL: 'test-commentary',
  GEMINI_TIMEOUT_MS: '1500',
  COMMENTARY_AI_RPM: '100000',
  MODERATION_REQUIRED: 'true',
  TRUST_PROXY: '0',
};
