// Runs only the tests that cover what changed since a git ref (default HEAD,
// i.e. uncommitted work; untracked files count too): Vitest follows the
// import graph itself (--changed), Playwright gets the specs chosen by
// changed-specs.mjs. Arguments after the ref go to Playwright. The
// end-to-end tests run in Chromium only; E2E_ALL_BROWSERS=1 adds WebKit, as
// the merge run does.
//   pnpm test:changed                       uncommitted changes
//   pnpm test:changed main --workers=1      everything since main
import { execFileSync } from 'node:child_process'
import { specsFor } from './changed-specs.mjs'

const [base = 'HEAD', ...playwrightArgs] = process.argv.slice(2)
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean)
const files = [
  ...git('diff', '--name-only', base),
  ...git('ls-files', '--others', '--exclude-standard'),
]
if (files.length === 0) {
  console.log(`Nothing changed since ${base}.`)
  process.exit(0)
}

const run = (cmd, args) =>
  execFileSync(cmd, args, { stdio: 'inherit', env: process.env })

run('pnpm', ['exec', 'vitest', 'run', '--changed', base, '--passWithNoTests'])

const specs = specsFor(files)
if (specs.length === 0) {
  console.log('No end-to-end spec covers these changes.')
} else {
  console.log(
    `End-to-end: ${specs === 'all' ? 'every spec' : specs.join(', ')}`,
  )
  run('pnpm', [
    'exec',
    'playwright',
    'test',
    ...(specs === 'all' ? [] : specs.map((s) => `e2e/${s}.spec.ts`)),
    ...(process.env.E2E_ALL_BROWSERS ? [] : ['--project=chromium']),
    ...playwrightArgs,
  ])
}
