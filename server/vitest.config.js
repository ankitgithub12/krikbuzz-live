import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    globalSetup: './tests/globalSetup.js',
    setupFiles: ['./tests/setup.js'],
    // Each file runs a whole server; a laptop running many at once times out.
    maxWorkers: 3,
    testTimeout: 15_000,
    hookTimeout: 20_000,
  },
});
