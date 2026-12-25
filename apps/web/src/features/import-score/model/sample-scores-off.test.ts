import { expect, it } from 'vitest'
import { sampleScores } from 'virtual:sample-scores'

// The unit tests build like a release (no DEVELOPMENT_TOOLS): the samples'
// images reach a bundle only through sample-scores.ts, which they never load.
it.skipIf(import.meta.env.DEVELOPMENT_TOOLS === 'true')(
  'a build without developer tools has no sample scores',
  () => {
    expect(sampleScores).toEqual([])
  },
)
