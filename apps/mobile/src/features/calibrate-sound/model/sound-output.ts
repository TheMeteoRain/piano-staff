import { computed, onScopeDispose, ref, watch } from 'nativescript-vue'
import {
  dismissGuide,
  mayShowGuide,
  rememberOutput,
  soundAdvice,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'

/** played this long, the learner has heard whether the playhead is ahead */
const HEARD_MS = 5_000
const GUIDE = 'calibrate-sound'

export type SoundOutput = ReturnType<typeof useSoundOutput>

/**
 * The sound output and its delay (core, calibration.ts), as on the web, but
 * always known by name: Android tells it without a permission. An output
 * calibrated before gets its delay at once and a new one is told of; `advice`
 * is what to say, and `close` leaves the delay as it is for this output.
 */
export function useSoundOutput(playing: () => boolean) {
  const { preferences, soundOutputs } = useAdapters()
  const delay = usePreference('soundDelayMs')
  const outputs = usePreference('soundOutputs')
  const name = ref<string>()
  const changed = ref(false)
  const suggested = ref(false)

  function save(delayMs: number) {
    delay.value = delayMs
    changed.value = false
    if (name.value)
      outputs.value = rememberOutput(
        outputs.value,
        { name: name.value },
        delayMs,
      )
  }

  /** `heard`: the music stopped after playing for a while */
  async function look(heard: boolean) {
    name.value = await soundOutputs.current()
    const advice = soundAdvice(
      outputs.value,
      { name: name.value },
      delay.value,
    )
    changed.value = false
    if (advice === 'calibrate')
      suggested.value ||=
        heard && mayShowGuide(preferences, GUIDE, { busy: playing() })
    else if (advice === 'remember') save(delay.value)
    else if (advice && 'use' in advice) save(advice.use)
    else changed.value = !!advice
  }
  let since = 0
  watch(playing, (on) => {
    if (on) since = Date.now()
    void look(!on && Date.now() - since >= HEARD_MS)
  })
  const stop = soundOutputs.onChange(() => void look(false))
  void look(false)
  onScopeDispose(stop)

  return {
    delay,
    name,
    save,
    advice: computed(() =>
      changed.value
        ? { changed: true, name: name.value }
        : suggested.value
          ? { changed: false }
          : undefined,
    ),
    close() {
      if (changed.value) return save(delay.value)
      dismissGuide(preferences, GUIDE)
      suggested.value = false
    },
  }
}
