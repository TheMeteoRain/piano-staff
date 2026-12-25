import type { CoverageReportOptions } from 'monocart-coverage-reports'

// Where the end-to-end coverage goes: e2e/test.ts adds each Chromium page's
// V8 coverage, scripts/coverage-all.mjs turns it into Istanbul data.
export const e2eCoverage: CoverageReportOptions = {
  name: 'piano-staff end-to-end coverage',
  outputDir: 'coverage/e2e',
  // the app's own bundles, not the workers' Verovio or the photo reader
  entryFilter: (entry) =>
    new URL(entry.url).pathname.startsWith('/assets/') &&
    entry.url.endsWith('.js') &&
    !entry.url.includes('/rolldown-runtime-'),
  sourceFilter: (path) =>
    /(^|\/)(src|packages\/[\w-]+\/src)\//.test(path) &&
    !path.includes('node_modules'),
  // the source maps name the app's files from apps/web (src/...)
  sourcePath: (path) => path.replace(/^(\.\.\/)*src\//, 'apps/web/src/'),
}
