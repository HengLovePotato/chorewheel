import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Integration test files share one database, so run files one at a time.
    fileParallelism: false,
    hookTimeout: 30_000,
    testTimeout: 15_000,
    coverage: { include: ['src/**'] },
  },
});
