import { availableParallelism, freemem, loadavg } from 'node:os'
import { defineConfig, devices, type Project } from '@playwright/test'

// End-to-end tests run against the production build of apps/web, in Chromium
// and in WebKit (the engine behind Safari and the Tauri app on macOS and Linux).
// E2E_PORT serves the build elsewhere, so worktrees testing at once don't
// reuse each other's server.
const port = Number(process.env.E2E_PORT ?? 4173)

// Each test engraves scores with Verovio, and too many parallel browsers run
// the machine out of memory and time out: one worker while the machine is
// busy, more while memory and processors are free. E2E_WORKERS overrides it.
function workers() {
  if (process.env.E2E_WORKERS) return Number(process.env.E2E_WORKERS)
  const freeGb = freemem() / 2 ** 30
  const load = loadavg()[0] / availableParallelism()
  if (freeGb >= 12 && load < 0.5) return 3
  if (freeGb >= 6 && load < 0.75) return 2
  return 1
}

const browsers: [string, Project['use']][] = [
  [
    'chromium',
    {
      ...devices['Desktop Chrome'],
      // the audio clock runs on a timer: a sound device that stalls would
      // stop it, and the playhead with it
      launchOptions: { args: ['--disable-audio-output'] },
    },
  ],
  ['webkit', devices['Desktop Safari']],
]

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // GitHub's parts share out single tests: one file holds a sixth of them
  fullyParallel: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // GitHub's machines are several times slower than a developer's
  timeout: process.env.CI ? 90_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  workers: workers(),
  // on GitHub: the log, notes on the run's page, and the part's results for
  // the e2e-report job
  reporter: process.env.CI ? [['list'], ['github'], ['blob']] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: process.env.CI ? 'on-first-retry' : 'off',
  },
  // each browser first imports the stored pieces (e2e/pieces.setup.ts)
  projects: browsers.flatMap(([name, device]) => [
    { name: `${name}-setup`, testMatch: /\.setup\.ts$/, use: { ...device } },
    {
      name,
      use: { ...device },
      dependencies: [`${name}-setup`],
      // GitHub's machines have no graphics card: WebKit draws on the
      // processor, and several at once take longer in all and time out
      ...(process.env.CI && name === 'webkit' && { workers: 1 }),
    },
  ]),
  webServer: {
    // DEVELOPMENT_TOOLS adds the developer pages the engine tests drive;
    // the empty account setting wins over a developer's .env.local;
    // e2e-build.mjs skips the build when nothing it bundles changed
    command: `DEVELOPMENT_TOOLS=true VITE_ACCOUNT_API= node scripts/e2e-build.mjs && pnpm --filter web preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    // a preview already running on this port (this worktree's) is used as is
    reuseExistingServer: !process.env.CI,
  },
})
