// Listening to the start of a score from the list, as on the web: about ten
// seconds, one score at a time.
import { Application } from '@nativescript/core'
import { computed, onScopeDispose, ref } from 'nativescript-vue'
import type { Piece } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { scoreFile } from '@/shared/lib/score-file'

const LISTEN_MS = 10_000
const EVERY_MS = 200

export function useListen() {
  const adapters = useAdapters()
  const { listening } = adapters
  /** the piece that plays, or is about to */
  const now = ref<string>()
  const loading = ref(false)
  const failed = ref<string>()
  /** how far into the excerpt, 0 to 1 */
  const share = ref(0)
  let turn = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  function stop() {
    turn++
    clearTimeout(timer)
    if (now.value !== undefined) listening.stop()
    now.value = undefined
    loading.value = false
    share.value = 0
  }

  async function start(piece: Piece) {
    stop()
    const mine = turn
    now.value = piece.id
    loading.value = true
    failed.value = undefined
    try {
      const file = await scoreFile(piece, adapters, { opening: true })
      if (mine !== turn) return
      if (!file) throw new Error('No score to play')
      const length = await listening.start(file, LISTEN_MS)
      if (mine !== turn) return
      loading.value = false
      const follow = async () => {
        const { position, playing } = await listening.state()
        if (mine !== turn) return
        share.value = Math.min(1, position / length)
        if (playing && share.value < 1)
          timer = setTimeout(() => follow().catch(stop), EVERY_MS)
        else stop()
      }
      await follow()
    } catch (error) {
      if (mine !== turn) return
      console.warn('Could not play a score', error)
      stop()
      failed.value = piece.id
    }
  }

  Application.on(Application.suspendEvent, stop)
  onScopeDispose(() => {
    Application.off(Application.suspendEvent, stop)
    stop()
  })
  return {
    now: computed(() => now.value),
    loading: computed(() => loading.value),
    failed: computed(() => failed.value),
    share: computed(() => share.value),
    start,
    stop,
  }
}
export type Listen = ReturnType<typeof useListen>
