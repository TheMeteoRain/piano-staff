// What the score that is looked at says of itself, read while its page is
// open: the names and marks in its file at once, how long it plays after its
// first page is drawn, so the page never waits for it.
import { onBeforeUnmount, shallowRef, watch } from 'vue'
import type { ReadScore } from '@piano-staff/core'
import { readScoreFile } from '@piano-staff/core/score-edit'
import { useAdapters } from '@/shared/adapters'
import type { Music } from './music'
import { durationOf } from './pictures'

export function useReadScore(music: () => Music) {
  const { notation, exporter } = useAdapters()
  const read = shallowRef<ReadScore>({ durationMs: null })
  let here = true
  const still = (key: string) => () => here && music().key === key

  watch(
    () => music().key,
    async (key) => {
      read.value = { durationMs: null }
      try {
        const file = await music().score()
        const names = file && (await readScoreFile(file, exporter))
        if (still(key)()) read.value = { ...names, durationMs: read.value.durationMs }
      } catch (error) {
        console.warn('Could not read what a score states', error)
      }
    },
    { immediate: true, flush: 'sync' },
  )
  /** Works out how long it plays; for when its first page is there. */
  async function time() {
    const { key } = music()
    const durationMs = await durationOf(music(), notation, still(key))
    if (still(key)()) read.value = { ...read.value, durationMs }
  }
  onBeforeUnmount(() => (here = false))
  return { read, time }
}
