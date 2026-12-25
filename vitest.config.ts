import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      'apps/web',
      'packages/*',
      // plain TypeScript modules of the mobile app; its views need a device
      {
        test: {
          name: 'mobile',
          root: 'apps/mobile',
          include: ['src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'scripts',
          root: 'scripts',
          include: ['**/*.test.mjs', '**/*.test.ts'],
          environment: 'node',
        },
      },
    ],
    // phase 2 adds the first unit tests
    passWithNoTests: true,
    // `pnpm coverage` writes coverage/unit; `pnpm coverage:all` merges it
    // with the end-to-end coverage into coverage/index.html
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'json'],
      reportsDirectory: 'coverage/unit',
      include: ['packages/*/src/**/*.{ts,vue}', 'apps/web/src/**/*.{ts,vue}'],
      exclude: [
        '**/*.test.ts',
        '**/*.d.ts',
        '**/test/**',
        '**/*.wasm*',
      ],
    },
  },
})
