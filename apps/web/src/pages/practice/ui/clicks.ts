import type { Metronome } from '@piano-staff/core'

/** What the metronome can click on, slowest first. */
export const CLICKS: { value: Metronome; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'measure', label: 'Measure' },
  { value: 'two', label: '2 beats' },
  { value: 'beat', label: 'Beat' },
  { value: 'half', label: '½ beat' },
]
