<script setup lang="ts">
// The score as printed: pages engraved for paper, black on white in every
// theme, one per sheet. Hidden on screen; when it holds pages, printing
// shows only them and leaves the app out.
defineProps<{ pages: string[] }>()
</script>

<template>
  <Teleport to="body">
    <div class="print-score paper" aria-hidden="true">
      <!-- eslint-disable vue/no-v-html -- SVG engraved by Verovio from the learner's own score -->
      <div v-for="(svg, i) in pages" :key="i" class="print-page" v-html="svg" />
      <!-- eslint-enable vue/no-v-html -->
    </div>
  </Teleport>
</template>

<style>
.print-score {
  display: none;
}
@media print {
  @page {
    margin: 12mm;
  }
  body:has(> .print-score .print-page) > :not(.print-score) {
    display: none !important;
  }
  body:has(> .print-score .print-page) {
    background: none;
  }
  .print-score {
    display: block;
    color: var(--page-ink);
  }
  .print-page {
    break-after: page;
  }
  .print-page:last-child {
    break-after: auto;
  }
  .print-page svg {
    display: block;
    width: 100%;
    height: auto;
    fill: currentColor;
  }
  .print-page .staff > path {
    /* over Verovio's own id-scoped rule that strokes in the note colour */
    stroke: var(--page-ink) !important;
  }
  .print-page .mNum,
  .print-page .mNum text,
  .print-page .mNum tspan {
    font-family: var(--font-sans);
    font-style: normal;
  }
}
</style>
