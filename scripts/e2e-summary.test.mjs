import { expect, test } from 'vitest'
import { summary } from './e2e-summary.mjs'

test('counts each file and shows what failed', () => {
  const run = (status, message) => ({
    projectName: 'webkit',
    status,
    results: [{ duration: 1500, ...(message && { error: { message } }) }],
  })
  const text = summary({
    stats: { expected: 1, unexpected: 1, flaky: 0, skipped: 0 },
    suites: [
      {
        title: 'a.spec.ts',
        specs: [{ title: 'works', line: 3, tests: [run('expected')] }],
        suites: [
          {
            title: 'on a phone',
            specs: [{ title: 'breaks', line: 9, tests: [run('unexpected', '\u001b[31mToo late\u001b[39m')] }],
          },
        ],
      },
    ],
  })
  expect(text).toMatchInlineSnapshot(`
    "## ❌ Browser tests

    **1 passed**, 1 failed, 0 passed on the second try, 0 skipped

    #### ❌ webkit › a.spec.ts:9 › on a phone › breaks

    \`\`\`
    Too late
    \`\`\`

    <details><summary>Every file, slowest first</summary>

    | File | Browser | Passed | Failed | Second try | Skipped | Time |
    |---|---|--:|--:|--:|--:|--:|
    | a.spec.ts | webkit | 1 | 1 |  |  | 3 s |

    </details>"
  `)
})
