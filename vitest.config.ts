import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary'],
      // The local server and shared contracts carry the safety rules.
      // Entry scripts only wire services together and are excluded.
      include: ['src/server/**/*.ts', 'src/shared/**/*.ts'],
      exclude: [
        'src/server/dev.ts',
        'src/server/start-*.ts',
        'src/shared/fixtures/**',
      ],
      // Floor set just below the level measured on 2026-11-15
      // (88.7 / 81.5 / 97.9 / 89.6). Raise it as coverage improves.
      thresholds: {
        statements: 85,
        branches: 78,
        functions: 95,
        lines: 86,
      },
    },
  },
});
