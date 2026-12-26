import { onScopeDispose, ref, watch, type Ref } from 'nativescript-vue'
import { guestOf, type Piece } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useNotationPaper } from '@/shared/lib/notation-paper'

// Shared is a long list: its pictures are drawn one after another, and those
// of tiles scrolled past meanwhile are left out
let drawing: Promise<unknown> = Promise.resolve()
// engraving takes frames from a list that moves
let still: Promise<unknown> = Promise.resolve()
let release: (() => void) | undefined
/** The list started or stopped moving; nothing new is drawn while it does. */
export function holdPictures(moving: boolean) {
  if (moving && !release)
    still = new Promise<void>((done) => (release = done))
  else if (!moving) {
    release?.()
    release = undefined
  }
}
/** the pictures of Shared already there */
const there = new Map<string, string>()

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
  let gone = false
  onScopeDispose(() => (gone = true))
  watch(
    key,
    async (mine) => {
      const guest = guestOf(piece().id)
      src.value = there.get(kind + mine) ?? ''
      failed.value = false
      if (src.value) return
      const shown = () => !gone && mine === key()
      async function draw() {
        if (!shown()) return
        try {
          const image = await thumbnails[kind](piece(), { dark: dark.value })
          if (guest) there.set(kind + mine, image)
          if (shown()) src.value = image
        } catch (error) {
          console.log(`[${kind}] ${mine}: ${String(error)}`)
          if (shown()) failed.value = true
        }
      }
      if (guest) drawing = drawing.then(() => still).then(draw)
      else await draw()
    },
    { immediate: true },
  )
  return { src: src as Readonly<Ref<string>>, failed, dark, paperClass }
}
