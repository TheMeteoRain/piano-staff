<script setup lang="ts">
// The note drill's moving row: a staff engraved with hidden slot notes (so
// it says where each place of the row is), and each note engraved on its
// own at the staff's height, laid over it and moved by a transform on every
// animation frame from the game's clock (`row`). Answered notes keep their
// right or wrong look and their letter as they travel on to the left. Notes
// move on every frame: they are the content.
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import {
  movingNoteMei,
  slotsMei,
  type DrillId,
  type MovingNote,
} from '@piano-staff/core'
import { notePositions, staffLines } from '@piano-staff/engine'
import { DrillStaff } from '@/entities/drill'
import { useAdapters } from '@/shared/adapters'

const props = defineProps<{
  drill: DrillId
  /** places after the question line */
  ahead: number
  wide: boolean
  row: (ahead: number) => MovingNote[]
}>()

const { notation } = useAdapters()
const staffMei = slotsMei(props.drill, props.ahead + 2, { wide: props.wide })

interface Engraved {
  svg: string
  /** the notehead's middle, as a fraction of the note's width */
  x: number
  /** width ÷ height */
  aspect: number
}
// each pitch engraved once per visit to the drill
const engraved = ref<Record<string, Engraved>>({})
const pending = new Set<string>()
function engrave(item: string) {
  if (engraved.value[item] || pending.has(item)) return
  pending.add(item)
  notation
    .snippet(movingNoteMei(props.drill, item))
    .then((svg) => {
      const [, w, h] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!
      engraved.value = {
        ...engraved.value,
        [item]: {
          svg,
          x: notePositions(svg).n0?.x ?? 0.5,
          aspect: Number(w) / Number(h),
        },
      }
    })
    .catch((error) => console.warn('Could not engrave a note', error))
    .finally(() => pending.delete(item))
}

// the notes on the staff; changes only when one enters, leaves or is
// answered, while their place changes on every frame
const notes = shallowRef<MovingNote[]>([])
const host = ref<HTMLElement>()
const elements = new Map<number, HTMLElement>()
let slots: number[] = []
let frame = 0

// where a place of the row is, as a fraction of the staff's width; between
// places in proportion, past either end at the last spacing
function slotX(slot: number): number {
  const n = slots.length
  const i = Math.min(Math.max(Math.floor(slot), 0), n - 2)
  return slots[i]! + (slots[i + 1]! - slots[i]!) * (slot - i)
}

function draw() {
  frame = requestAnimationFrame(draw)
  const row = props.row(props.ahead)
  const key = row.map((n) => `${n.index}${n.mark}`).join()
  if (key !== notes.value.map((n) => `${n.index}${n.mark}`).join()) {
    notes.value = row
    row.forEach((n) => engrave(n.item))
  }
  const box = host.value
  if (!box || slots.length < 2) return
  const width = box.clientWidth
  const height = box.clientHeight
  for (const note of row) {
    const el = elements.get(note.index)
    const art = engraved.value[note.item]
    if (!el || !art) continue
    const left = slotX(note.slot) * width - art.x * art.aspect * height
    el.style.transform = `translateX(${left.toFixed(2)}px)`
    el.style.opacity = String(note.opacity)
  }
}

// the question line's band: the staff and about three staff spaces above
// and below it, as fractions of the staff's height (Penpot, Note game)
const band = ref<{ top: number; bottom: number }>()

function onStaff(svg: string) {
  const lines = staffLines(svg)
  band.value = lines && {
    top: lines.top - 3.2 * lines.space,
    bottom: lines.bottom + 3.2 * lines.space,
  }
  const at = notePositions(svg)
  slots = Array.from({ length: props.ahead + 2 }, (_, i) => at[`n${i}`]?.x ?? 0)
}

onMounted(() => (frame = requestAnimationFrame(draw)))
onBeforeUnmount(() => cancelAnimationFrame(frame))

function bind(index: number, el: unknown) {
  if (el) elements.set(index, el as HTMLElement)
  else elements.delete(index)
}

const COLOUR: Record<MovingNote['mark'], string> = {
  current: 'text-note',
  next: 'text-note',
  right: 'text-accent',
  wrong: 'text-warn',
}
</script>

<template>
  <DrillStaff :mei="staffMei" @engraved="onStaff">
    <template #under="{ positions }">
      <slot name="under" :line="positions.n1?.x" :band="band" />
    </template>
    <div ref="host" class="absolute inset-0" data-testid="moving-notes">
      <div
        v-for="note in notes"
        :key="note.index"
        :ref="(el) => bind(note.index, el)"
        :class="[
          'absolute inset-y-0 left-0 opacity-0 will-change-transform',
          COLOUR[note.mark],
        ]"
        :data-index="note.index"
        :data-mark="note.mark"
      >
        <template v-if="engraved[note.item]">
          <!-- eslint-disable-next-line vue/no-v-html -- SVG engraved by Verovio from the app's own MEI -->
          <div class="moving-note h-full" v-html="engraved[note.item]!.svg" />
          <span
            v-if="note.mark === 'right' || note.mark === 'wrong'"
            :class="[
              'absolute -top-3 -translate-x-1/2 rounded-sm px-2 py-1.5 text-control leading-none font-bold text-on-accent',
              note.mark === 'right' ? 'bg-accent' : 'bg-warn',
            ]"
            :style="{
              left: `${engraved[note.item]!.x * 100}%`,
            }"
            aria-hidden="true"
            >{{ note.item }}</span
          >
        </template>
      </div>
    </div>
  </DrillStaff>
</template>

<style scoped>
.moving-note :deep(svg) {
  color: inherit;
  display: block;
  height: 100%;
  width: auto;
  fill: currentColor;
}
</style>
