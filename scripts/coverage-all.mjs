// `pnpm coverage:all`: the unit tests' coverage (Vitest, V8) and the
// end-to-end tests' coverage (Playwright in Chromium, V8) merged into one
// report at coverage/index.html, with a summary per package. Arguments go to
// Playwright (`pnpm coverage:all e2e/library.spec.ts`). WebKit has no
// JavaScript coverage API, so the end-to-end part runs Chromium only.
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { CoverageReport } from 'monocart-coverage-reports'
import { e2eCoverage } from '../e2e/coverage-options.ts'

const root = new URL('..', import.meta.url).pathname
const run = (args, env = {}) => {
  try {
    execFileSync('pnpm', args, {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, ...env },
    })
    return true
  } catch {
    return false
  }
}

rmSync(`${root}coverage`, { recursive: true, force: true })
const unit = run(['exec', 'vitest', 'run', '--coverage'])
const e2e = run(
  [
    'exec',
    'playwright',
    'test',
    '--project=chromium',
    ...process.argv.slice(2),
  ],
  { E2E_COVERAGE: '1' },
)

process.chdir(root)
await new CoverageReport({ ...e2eCoverage, reports: ['json'] }).generate()

// both as Istanbul data, keyed by the path from the repository root
const relative = (path) => path.replace(root, '').replace(/^(\.\.\/)+/, '')
const load = (file) =>
  Object.fromEntries(
    Object.entries(JSON.parse(readFileSync(file, 'utf8'))).map(
      ([path, data]) => [relative(path), { ...data, path: relative(path) }],
    ),
  )
const merged = new CoverageReport({
  name: 'piano-staff coverage (unit and end-to-end)',
  outputDir: 'coverage',
  clean: false,
  reports: ['html', 'text-summary', 'json-summary'],
})
for (const file of [
  'coverage/unit/coverage-final.json',
  'coverage/e2e/coverage-final.json',
])
  await merged.add(load(file))
await merged.generate()

// lines covered per package, from the summary
const summary = JSON.parse(
  readFileSync('coverage/coverage-summary.json', 'utf8'),
)
const packages = {}
for (const [file, { lines }] of Object.entries(summary)) {
  if (file === 'total') continue
  const name =
    relative(file).match(/^(apps\/[\w-]+|packages\/[\w-]+)/)?.[1] ?? 'other'
  packages[name] ??= { covered: 0, total: 0 }
  packages[name].covered += lines.covered
  packages[name].total += lines.total
}
console.log('\nLines covered per package')
for (const [name, { covered, total }] of Object.entries(packages).sort())
  console.log(
    `  ${name.padEnd(26)} ${((100 * covered) / total).toFixed(1).padStart(5)}%  ${covered}/${total}`,
  )
console.log('\nReport: coverage/index.html')

if (!unit || !e2e) {
  console.error(
    `Some ${unit ? 'end-to-end' : 'unit'} tests failed; the report covers the tests that ran.`,
  )
  process.exit(1)
}
