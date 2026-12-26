import { ref, watch, type Ref } from 'nativescript-vue'
import type { Piece } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useNotationPaper } from '@/shared/lib/notation-paper'

/** A picture of a piece as saved, engraved once on white paper, or in the
 * dark theme's colours with Match theme (ThumbnailImages): its first bars
 * (`image`) or its first page (`page`). Empty until it is there. */
export function usePicture(piece: () => Piece, kind: 'image' | 'page') {
  const { thumbnails } = useAdapters()
  const { dark, paperClass } = useNotationPaper()
  const src = ref('')
  const failed = ref(false)
  const key = () =>
    `${piece().id}:${piece().scoreHash}:${piece().edits}:${dark.value}`
  watch(
    key,
    async (drawing) => {
      src.value = ''
      failed.value = false
      try {
        const image = await thumbnails[kind](piece(), { dark: dark.value })
        if (drawing === key()) src.value = image
      } catch (error) {
        console.log(`[${kind}] ${drawing}: ${String(error)}`)
        if (drawing === key()) failed.value = true
      }
    },
    { immediate: true },
  )
  return { src: src as Readonly<Ref<string>>, failed, dark, paperClass }
}
