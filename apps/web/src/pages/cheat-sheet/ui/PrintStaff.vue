<script setup lang="ts">
// Notes on the staff as printed: nothing but the music, on one A4 page, every
// note on the one staff as on screen. Both ways of turning the paper are laid
// out, and the print dialog's choice picks one. Out of sight on screen;
// `ready` when it can be printed.
import type { NoteLook, StaffChoice } from '@piano-staff/core'
import PrintedStaff from './PrintedStaff.vue'

const props = defineProps<{
  staff: StaffChoice
  notes: string[]
  marks: string[]
  named: string[]
  look: NoteLook
  inside: boolean
}>()
const emit = defineEmits<{ ready: [] }>()

// A4 without its 12mm margins, in CSS px (96 to an inch)
const LONG = 1030
const SHORT = 702
const PAGES = [
  { way: 'landscape', width: LONG, height: SHORT },
  { way: 'portrait', width: SHORT, height: LONG },
]
let waiting = PAGES.length
const laidOut = () => --waiting || emit('ready')
</script>

<template>
  <Teleport to="body">
    <div class="print-staff-sheet paper" aria-hidden="true" inert>
      <div
        v-for="p in PAGES"
        :key="p.way"
        :data-way="p.way"
        :style="{ width: `${p.width}px`, height: `${p.height}px` }"
      >
        <PrintedStaff
          v-bind="props"
          :width="p.width"
          @ready="laidOut"
        />
      </div>
    </div>
  </Teleport>
</template>

<style>
.print-staff-sheet {
  position: fixed;
  inset: 0 auto auto 0;
  z-index: -1;
  visibility: hidden;
}
@media print {
  @page {
    margin: 12mm;
  }
  body:has(> .print-staff-sheet) > :not(.print-staff-sheet) {
    display: none !important;
  }
  body:has(> .print-staff-sheet) {
    background: none;
  }
  .print-staff-sheet {
    position: static;
    visibility: visible;
  }
}
@media print and (orientation: landscape) {
  .print-staff-sheet > [data-way='portrait'] {
    display: none;
  }
}
@media print and (orientation: portrait) {
  .print-staff-sheet > [data-way='landscape'] {
    display: none;
  }
}
</style>
