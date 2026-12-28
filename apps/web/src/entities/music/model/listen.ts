// Listening to the start of a score from a list: about ten seconds, one
// score at a time, the same one wherever its button is.
import { computed, onScopeDispose, readonly, ref, shallowRef } from 'vue'
import { clip, type Part } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { whenHidden } from '@/shared/lib/app-hidden'
import type { Music } from './music'

const LISTEN_MS = 10_000
const PARTS: Part[] = ['rh', 'lh', 'other']

/** `ended` runs when a score has played to its end, not when it is stopped. */
export function useListen(ended: () => void = () => {}) {
  const { notation, player, noteSound } = useAdapters()
  const now = shallowRef<string>()
  const loading = ref(false)
  const failed = ref<string>()
  /** how far into the excerpt, 0 to 1 */
  const share = ref(0)
  let turn = 0
  let frame = 0

  function stop() {
    turn++
    cancelAnimationFrame(frame)
    if (now.value !== undefined) player.stop()
    now.value = undefined
    loading.value = false
    share.value = 0
  }

  async function start(id: string, music: Music) {
    stop()
    const mine = turn
    now.value = id
    loading.value = true
    failed.value = undefined
    // the press lets the browser start the sound; loading takes longer
    noteSound.play([])
    try {
      const file = await music.opening()
      if (mine !== turn) return
      if (!file) throw new Error('No score to play')
      const { playback } = await notation.load(file)
      if (mine !== turn) return
      const part = clip(playback, LISTEN_MS)
      await player.load(part)
      if (mine !== turn) return
      player.setLoop(null)
      player.setTempo(1)
      player.setMetronome('off')
      player.setAppSound(true)
      for (const p of PARTS) player.setMuted(p, false)
      player.play(0)
      loading.value = false
      const follow = () => {
        if (mine !== turn) return
        share.value = Math.min(1, player.position() / part.durationMs)
        if (share.value >= 1 || !player.playing()) {
          stop()
          ended()
        } else frame = requestAnimationFrame(follow)
      }
      frame = requestAnimationFrame(follow)
    } catch (error) {
      if (mine !== turn) return
      console.warn('Could not play a score', error)
      stop()
      failed.value = id
    }
  }

  onScopeDispose(stop)
  whenHidden(stop)
  return {
    now: readonly(now),
    loading: readonly(loading),
    failed: readonly(failed),
    share: readonly(share),
    playing: computed(() => now.value !== undefined && !loading.value),
    start,
    stop,
    toggle: (id: string, music: Music) =>
      now.value === id ? stop() : void start(id, music),
  }
}
export type Listen = ReturnType<typeof useListen>
