import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      ...(process.env.API_TEST_DATABASE_URL && {
        thresholds: { statements: 60, branches: 60, functions: 60, lines: 60 },
      }),
    },
  },
});
