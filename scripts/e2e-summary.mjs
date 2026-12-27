// Playwright's merged JSON report as a summary for GitHub's run page:
//   node scripts/e2e-summary.mjs results.json
import { readFileSync } from 'node:fs'
import { stripVTControlCharacters } from 'node:util'

export function summary({ suites, stats }) {
  const files = new Map()
  const failed = []
  const walk = (suite, file, titles) => {
    for (const { tests, title, line } of suite.specs ?? [])
      for (const test of tests) {
        const browser = test.projectName.replace('-setup', '')
        const row = files.get(`${file} ${browser}`) ?? {
          file, browser, expected: 0, unexpected: 0, flaky: 0, skipped: 0, ms: 0,
        }
        files.set(`${file} ${browser}`, row)
        row[test.status]++
        for (const result of test.results) row.ms += result.duration
        if (test.status === 'expected' || test.status === 'skipped') continue
        const error = test.results.find((r) => r.error)?.error.message ?? ''
        failed.push({
          name: `${test.status === 'flaky' ? '🟡 Passed on the second try' : '❌'} ${browser} › ${file}:${line} › ${[...titles, title].join(' › ')}`,
          error: stripVTControlCharacters(error).replaceAll('```', "~~~"),
        })
      }
    for (const child of suite.suites ?? [])
      walk(child, file, [...titles, child.title])
  }
  for (const suite of suites) walk(suite, suite.title, [])
  const rows = [...files.values()].sort((a, b) => b.ms - a.ms)
  return [
    `## ${stats.unexpected ? '❌' : '✅'} Browser tests`,
    '',
    `**${stats.expected} passed**, ${stats.unexpected} failed, ${stats.flaky} passed on the second try, ${stats.skipped} skipped`,
    '',
    ...failed.flatMap(({ name, error }) => [`#### ${name}`, '', '```', error, '```', '']),
    '<details><summary>Every file, slowest first</summary>',
    '',
    '| File | Browser | Passed | Failed | Second try | Skipped | Time |',
    '|---|---|--:|--:|--:|--:|--:|',
    ...rows.map(
      (r) =>
        `| ${r.file} | ${r.browser} | ${r.expected} | ${r.unexpected || ''} | ${r.flaky || ''} | ${r.skipped || ''} | ${Math.round(r.ms / 1000)} s |`,
    ),
    '',
    '</details>',
  ].join('\n')
}

if (import.meta.main)
  console.log(summary(JSON.parse(readFileSync(process.argv[2], 'utf8'))))
