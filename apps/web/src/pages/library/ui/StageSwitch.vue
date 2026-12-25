<script setup lang="ts">
// The stage switch, the Library's first control (FEATURES.md › Organising
// the Library › Stages): a track holding Learning · Backlog · Done · All with
// their counts; the chosen item is a card with the Rest shadow and an accent
// count. Desktop and tablet: 32px items sized to their text; phone: full
// width, 40px. On touch every item is 44px tall. While a piece is dragged (`dragFrom`, its stage) each other
// stage is a drop target: the one under the pointer lights up (accent wash,
// inner accent ring, accent label) with a "Move to Backlog" tooltip, and a
// drop emits `move`. Held over a stage for a moment, the piece opens it, to be
// dropped at a place in its list.
import { ref, watch } from 'vue'
import { STAGES, type LibraryStage, type PieceStage } from '@piano-staff/core'

const props = defineProps<{
  counts: Record<LibraryStage, number>
  dragFrom?: PieceStage
}>()
const stage = defineModel<LibraryStage>({ required: true })
const emit = defineEmits<{ move: [stage: PieceStage] }>()

const ITEMS: { value: LibraryStage; label: string }[] = [
  ...STAGES,
  { value: 'all', label: 'All' },
]
/** the stage a drop would move the piece to */
const over = ref<PieceStage>()

/** the stage under the dragged piece */
const hovered = ref<LibraryStage>()
const OPEN_MS = 600
watch(hovered, (value, _, onCleanup) => {
  if (!value || value === stage.value) return
  const timer = setTimeout(() => (stage.value = value), OPEN_MS)
  onCleanup(() => clearTimeout(timer))
})

const target = (value: LibraryStage, from?: PieceStage) =>
  from !== undefined && value !== 'all' && value !== from
watch(
  () => props.dragFrom,
  () => (hovered.value = over.value = undefined),
)
function onOver(e: DragEvent, value: LibraryStage, from?: PieceStage) {
  if (from) hovered.value = value
  if (!target(value, from)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  over.value = value as PieceStage
}
function onLeave(value: LibraryStage) {
  if (over.value === value) over.value = undefined
  if (hovered.value === value) hovered.value = undefined
}
function onDrop(e: DragEvent, value: LibraryStage, from?: PieceStage) {
  hovered.value = undefined
  over.value = undefined
  if (!target(value, from)) return
  e.preventDefault()
  emit('move', value as PieceStage)
}
</script>

<template>
  <div
    role="group"
    aria-label="Stage"
    class="flex h-10 w-full shrink-0 rounded-control bg-track p-[3px] @rail/shell:h-[38px] @rail/shell:w-fit pointer-coarse:h-[50px] pointer-coarse:@rail/shell:h-[50px]"
  >
    <button
      v-for="item in ITEMS"
      :key="item.value"
      type="button"
      :aria-pressed="stage === item.value"
      :data-over="over === item.value || undefined"
      :class="[
        'relative inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 text-control font-semibold whitespace-nowrap text-ink-2 transition-[color,background-color,box-shadow] duration-150 @rail/shell:flex-none @rail/shell:px-3.5',
        'aria-pressed:bg-card aria-pressed:text-ink aria-pressed:shadow-rest',
        'pointer-fine:hover:text-ink',
        'data-over:bg-accent-soft data-over:text-accent data-over:shadow-none data-over:ring-2 data-over:ring-accent data-over:ring-inset',
      ]"
      @click="stage = item.value"
      @dragover="onOver($event, item.value, dragFrom)"
      @dragleave="onLeave(item.value)"
      @drop="onDrop($event, item.value, dragFrom)"
    >
      {{ item.label }}
      <span
        :class="[
          'pointer-events-none text-meta font-semibold',
          stage === item.value || over === item.value
            ? 'text-accent'
            : 'text-ink-2',
        ]"
        >{{ counts[item.value] }}</span
      >
      <span
        v-if="over === item.value"
        role="tooltip"
        class="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 flex h-[30px] -translate-x-1/2 items-center rounded-control bg-ink px-2.5 text-meta font-semibold whitespace-nowrap text-card shadow-raised"
      >
        Move to {{ item.label }}
      </span>
    </button>
  </div>
</template>
