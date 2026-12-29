import { computed, onScopeDispose, ref, watch } from 'vue'
import {
  rememberOutput,
  soundAdvice,
  type HeardOutput,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useGuides } from '@/shared/lib/guides'
import { usePreference } from '@/shared/lib/preferences'

/** heard this long, the output's reported delay has settled */
const HEARD_MS = 5_000

export type SoundOutput = ReturnType<typeof useSoundOutput>

/**
 * The sound output and its delay (core, calibration.ts). Known by name
 * (in a browser, once the learner turned that on), an output calibrated before gets its delay at
 * once and a new one is told of; known only by the delay it reports, a change
 * is noticed when the music stops. `advice` is what to say: that the sound
 * can be calibrated, once, or that the output changed. `close` leaves the
 * delay as it is for this output.
 */
export function useSoundOutput(playing: () => boolean) {
  const { player, soundOutputs } = useAdapters()
  const guides = useGuides()
  const delay = usePreference('soundDelayMs')
  const outputs = usePreference('soundOutputs')
  const naming = usePreference('soundOutputNames')
  /** the output in use, where its name is allowed */
  const name = ref<string>()
  /** the browser can tell names, once allowed */
  const offered = ref(false)
  void soundOutputs.permission
    ?.offered()
    .then((yes) => (offered.value = yes))

  const changed = ref<{ now: HeardOutput; delayMs?: number }>()
  const save = (delayMs: number, now?: HeardOutput) => {
    const output = now ?? { name: name.value, reportedMs: player.reportedDelay?.() }
    delay.value = delayMs
    changed.value = undefined
    if (output.name || output.reportedMs !== undefined)
      outputs.value = rememberOutput(outputs.value, output, delayMs)
  }

  /** `heard`: the music played long enough to go by the reported delay */
  async function look(heard: boolean) {
    if (naming.value || !soundOutputs.permission)
      name.value = await soundOutputs.current()
    if (!heard && !name.value) return
    const now = {
      name: name.value,
      reportedMs: heard ? player.reportedDelay?.() : undefined,
    }
    const advice = soundAdvice(outputs.value, now, delay.value)
    if (advice === 'calibrate') {
      if (heard) guides.offer('calibrate-sound', playing())
    } else if (advice === 'remember') save(delay.value, now)
    else if (advice && 'use' in advice) save(advice.use, now)
    else changed.value = advice && { now, delayMs: advice.delayMs }
  }
  let since = 0
  watch(playing, (on) => {
    if (on) since = performance.now()
    void look(!on && performance.now() - since >= HEARD_MS)
  })
  const stop = soundOutputs.onChange(() => void look(false))
  void look(false)
  onScopeDispose(() => {
    stop()
    guides.close('calibrate-sound')
  })

  return {
    delay,
    name,
    offered,
    naming,
    save,
    /** Asks to know the outputs by name; false when that isn't to be had. */
    async nameThem(): Promise<boolean> {
      if ((await soundOutputs.permission?.ask()) !== 'allowed') return false
      name.value = await soundOutputs.current()
      if (!name.value) return false
      naming.value = true
      // the delay as it stands is this output's
      if (delay.value || outputs.value) save(delay.value)
      return true
    },
    stopNaming() {
      naming.value = false
      name.value = undefined
    },
    advice: computed(() =>
      changed.value
        ? {
            changed: true,
            name: changed.value.now.name,
            delayMs: changed.value.delayMs,
          }
        : guides.showing.value === 'calibrate-sound'
          ? { changed: false }
          : undefined,
    ),
    use: () =>
      changed.value && save(changed.value.delayMs ?? delay.value, changed.value.now),
    close() {
      if (changed.value) save(delay.value, changed.value.now)
      else guides.dismiss('calibrate-sound')
    },
  }
}
