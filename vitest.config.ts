import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts', './packages/ink/test-setup.ts'],
    // Streaming/timing logic is tested with fake timers — no real-clock sleeps.
    fakeTimers: {
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    },
    include: [
      'packages/**/*.test.{ts,tsx}',
      'scripts/**/*.test.mjs',
      'demos/**/*.test.{ts,tsx}',
      'apps/*/src/**/*.test.{ts,tsx}',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary'],
      include: [
        'packages/core/src/**',
        'packages/lines/src/**',
        'packages/chat/src/**',
        'packages/agent/src/**',
        'packages/ink/src/**',
        'packages/tx/src/**',
        'packages/shadcn/src/**',
        'scripts/**/*.mjs',
      ],
      // Only meaningful source contributes to the threshold; CSS has no
      // executable lines and test files are not production source.
      exclude: [
        'packages/chat/src/**/*.css',
        'packages/shadcn/src/**/*.css',
        'packages/*/src/**/*.test.{ts,tsx}',
        'packages/*/src/**/test-helpers.{ts,tsx}',
        'packages/chat/src/exports.snapshot.json',
        'scripts/**/*.test.mjs',
      ],
      thresholds: {
        lines: 100,
        functions: 100,
        branches: 100,
        statements: 100,
      },
    },
  },
})
