// What builds without DEVELOPMENT_TOOLS get for `virtual:sample-scores`
// (vite.config.ts): no sample scores, so none of the images is emitted.
import type { SampleScore } from './sample-scores'

export const sampleScores: SampleScore[] = []

export const sampleFiles = async (_sample: SampleScore): Promise<File[]> => []
