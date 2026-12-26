<script setup lang="ts">
// The printed Notes on the staff for one way of turning the paper: the notes
// on their staff, as wide as the paper, and the names under them.
import { computed, nextTick, ref } from 'vue'
import {
  staffChartMei,
  staffStep,
  type NoteLook,
  type StaffChoice,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import LetteredNotes from './LetteredNotes.vue'

const props = defineProps<{
  staff: StaffChoice
  notes: string[]
  marks: string[]
  /** the notes whose name shows */
  named: string[]
  look: NoteLook
  inside: boolean
  /** in px */
  width: number
}>()
const emit = defineEmits<{ ready: [] }>()

// drawn here, not by the engraving, which spaces stems that go up and down
// unevenly
const drawn = computed(() => props.inside || props.look === 'quarter')
const mei = computed(() =>
  staffChartMei(
    props.staff,
    props.marks,
    props.notes,
    // as close as they go, so as large as the paper lets them
    8,
  ),
)
const space = ref(10)
// staff spaces the highest note needs over the staff: C4 on the bass, else C6
const above = computed(() => (props.staff === 'bass' ? 1.2 : 2.6))
const chart = ref<HTMLElement>()
const heads = ref<{ x: number; y: number }[]>([])
async function measure(svg: string) {
  const spaces = Number(svg.match(/viewBox="\S+ \S+ ([\d.]+)/)?.[1] ?? 0) / 18
  if (spaces) space.value = props.width / spaces
  await nextTick()
  const box = chart.value?.getBoundingClientRect()
  if (!box) return
  heads.value = props.notes.map((_, i) => {
    const r = chart.value!
      .querySelector(`[id="n${i}"] .notehead`)
      ?.getBoundingClientRect()
    return r
      ? { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top }
      : { x: 0, y: 0 }
  })
  await nextTick()
  emit('ready')
}
const pitch = computed(() => {
  const h = heads.value
  return h.length > 1 ? (h.at(-1)!.x - h[0]!.x) / (h.length - 1) : 0
})
const lettered = computed(() =>
  props.notes.map((note, i) => ({
    note,
    ...heads.value[i]!,
    landmark: props.marks.includes(note),
    up: staffStep(props.staff, note) < 4,
    named: props.inside && props.named.includes(note),
  })),
)
</script>

<template>
  <div class="flex flex-col">
    <div ref="chart" class="relative shrink-0">
      <DrillStaff
        :mei="mei"
        fit="box"
        :class="['print-staff w-fit', drawn && 'drawn']"
        @engraved="measure"
      />
      <LetteredNotes
        v-if="drawn && pitch"
        :notes="lettered"
        :look="look"
        :space="space"
      />
    </div>
      <div
        v-if="pitch && !inside && named.length"
        class="relative h-[1.3em] shrink-0 leading-tight font-bold"
        :style="{ fontSize: `${pitch * 0.42}px` }"
      >
        <span
          v-for="(n, i) in notes"
          v-show="named.includes(n)"
          :key="n"
          :class="[
            'absolute -translate-x-1/2',
            marks.includes(n) ? 'text-accent' : 'text-ink',
          ]"
          :style="{ left: `${heads[i]!.x}px` }"
          >{{ n[0]
          }}<span class="text-[0.72em] font-semibold text-ink-2">{{
            n[1]
          }}</span></span
        >
      </div>
  </div>
</template>

<style scoped>
.print-staff {
  padding-block: calc(v-bind(space) * v-bind(above) * 1px)
    calc(v-bind(space) * 2.6px);
}
.print-staff :deep(.drill-staff-box) {
  height: auto;
}
.print-staff :deep(svg[style*='--spaces']) {
  display: block;
  width: auto;
  max-width: none;
  height: calc(var(--spaces) * v-bind(space) * 1px);
}
/* the notes are engraved as eighths */
.print-staff :deep(.flag),
.drawn :deep(.notehead) {
  visibility: hidden;
}
</style>
