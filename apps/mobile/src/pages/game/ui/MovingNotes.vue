<script setup lang="ts">
// The moving notes of the note drill, laid over its staff (engraved once
// with hidden slot notes, whose places come in as `positions`). Each pitch
// is engraved once as its own image at the staff's height, in the note
// colour; answered notes are tinted right or wrong and keep that look as
// they travel on to the left. Every frame moves the images (translateX and
// opacity on the native views) from the game's clock (`row`). Notes move
// under reduced motion too: they are the content.
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'nativescript-vue'
import type { EventData, View } from '@nativescript/core'
import {
  cancelAnimationFrame,
  requestAnimationFrame,
} from '@nativescript/core/animation-frame'
import { movingNoteMei, type DrillId, type MovingNote } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useNotationPaper } from '@/shared/lib/notation-paper'

const props = defineProps<{
  drill: DrillId
  /** places after the question line */
  ahead: number
  row: (ahead: number) => MovingNote[]
  /** the staff's slot notes, in points */
  positions: Record<string, { x: number; y: number }>
  size: { width: number; height: number }
}>()

const { steadyFrames, thumbnails } = useAdapters()
const { dark } = useNotationPaper()

interface Engraved {
  src: string
  /** the notehead's middle, as a fraction of the image's width */
  x: number
  /** width ÷ height */
  aspect: number
}
const engraved = ref<Record<string, Engraved>>({})
const pending = new Set<string>()
function engrave(item: string) {
  if (engraved.value[item] || pending.has(item) || !props.size.width) return
  pending.add(item)
  thumbnails
    .snippet(movingNoteMei(props.drill, item), Math.round(props.size.width), {
      dark: dark.value,
    })
    .then((image) => {
      engraved.value = {
        ...engraved.value,
        [item]: {
          src: image.src,
          x: image.positions.n0?.x ?? 0.5,
          aspect: 1 / image.ratio,
        },
      }
    })
    .catch((error) => console.log(`[moving notes] ${String(error)}`))
    .finally(() => pending.delete(item))
}

// the notes on the staff; changes only when one enters, leaves or is
// answered, while their place changes on every frame
const notes = shallowRef<MovingNote[]>([])
const views = new Map<number, View>()
let frame = 0

// where a place of the row is, in points; between places in proportion,
// past either end at the last spacing
function slotX(slot: number): number {
  const n = props.ahead + 2
  const x = (i: number) => props.positions[`n${i}`]?.x ?? 0
  const i = Math.min(Math.max(Math.floor(slot), 0), n - 2)
  return x(i) + (x(i + 1) - x(i)) * (slot - i)
}

function draw() {
  frame = requestAnimationFrame(draw)
  const row = props.row(props.ahead)
  const key = row.map((n) => `${n.index}${n.mark}`).join()
  if (key !== notes.value.map((n) => `${n.index}${n.mark}`).join()) {
    notes.value = row
    row.forEach((n) => engrave(n.item))
  }
  const { height } = props.size
  if (!height || !props.positions.n1) return
  for (const note of row) {
    const view = views.get(note.index)
    const art = engraved.value[note.item]
    if (!view || !art) continue
    view.translateX = slotX(note.slot) - art.x * art.aspect * height
    view.opacity = note.opacity
  }
}

onMounted(() => {
  steadyFrames.hold()
  frame = requestAnimationFrame(draw)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  steadyFrames.release()
})

function bind(index: number, e: EventData) {
  views.set(index, e.object as View)
}
</script>

<template>
  <AbsoluteLayout :width="size.width" :height="size.height">
    <GridLayout
      v-for="note in notes"
      :key="note.index"
      :height="size.height"
      :width="(engraved[note.item]?.aspect ?? 0) * size.height"
      opacity="0"
      @loaded="bind(note.index, $event)"
      @unloaded="views.delete(note.index)"
    >
      <Image
        v-if="engraved[note.item]"
        :src="engraved[note.item]!.src"
        stretch="fill"
        :class="['moving-note', `moving-note-${note.mark}`]"
      />
      <Label
        v-if="
          engraved[note.item] &&
          (note.mark === 'right' || note.mark === 'wrong')
        "
        :text="note.item"
        horizontalAlignment="left"
        verticalAlignment="top"
        :marginLeft="
          engraved[note.item]!.x * engraved[note.item]!.aspect * size.height -
          24
        "
        :marginTop="8"
        width="48"
        :class="['pill', note.mark === 'right' ? 'pill-right' : 'pill-wrong']"
      />
    </GridLayout>
  </AbsoluteLayout>
</template>

<style>
.moving-note-right {
  tint-color: var(--accent);
}
.moving-note-wrong {
  tint-color: var(--warn);
}
</style>
