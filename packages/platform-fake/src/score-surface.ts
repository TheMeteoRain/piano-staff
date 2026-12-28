import type {
  LoadedScore,
  ScoreSurface,
  SurfaceMarks,
  SurfaceOptions,
} from '@piano-staff/core'
import { fakePlayer, type FakePlayer } from './player'

export interface FakeScoreSurface extends ScoreSurface {
  readonly player: FakePlayer
  readonly options?: SurfaceOptions
  readonly marks?: SurfaceMarks
}

/** ScoreSurface that opens a given score, remembers what it was asked to
 * draw and plays through a fake player. */
export function fakeScoreSurface(score: LoadedScore): FakeScoreSurface {
  const player = fakePlayer()
  let options: SurfaceOptions | undefined
  let marks: SurfaceMarks | undefined
  return {
    player,
    async open(_file, next) {
      options = next
      return score
    },
    async setOptions(next) {
      options = next
    },
    setMarks: (next) => void (marks = next),
    close: () => player.stop(),
    follow: () => undefined,
    setPlacing: () => {},
    get options() {
      return options
    },
    get marks() {
      return marks
    },
  }
}
