<script setup lang="ts">
// "Restart to update", above the profile at the foot of the sidebar, only
// while a new version of the desktop app is ready. Built as a NavLink, in
// the accent colour: a 48px icon square with a tooltip in the rail, a 38px
// row in the full sidebar.
import { Download } from 'lucide-vue-next'
import { useAppUpdate } from '@/shared/lib/app-updates'

const { state, restart } = useAppUpdate()
const LABEL = 'Restart to update'
</script>

<template>
  <button
    v-if="state?.kind === 'ready'"
    type="button"
    class="group relative flex size-12 items-center justify-center rounded-control text-body font-medium text-accent transition-[color,background-color] duration-150 full-side:h-[38px] full-side:w-auto full-side:justify-start full-side:gap-3 full-side:px-2.5 pointer-fine:hover:bg-nav-hover active:bg-accent-soft"
    @click="restart"
  >
    <Download
      aria-hidden="true"
      :stroke-width="1.8"
      class="size-5 shrink-0 full-side:size-[18px]"
    />
    <span class="sr-only full-side:not-sr-only full-side:whitespace-nowrap">{{
      LABEL
    }}</span>
    <!-- tooltip: rail only, pointer devices only -->
    <span
      aria-hidden="true"
      class="pointer-events-none absolute left-full top-1/2 z-30 ml-1.5 hidden h-[30px] -translate-y-1/2 items-center whitespace-nowrap rounded-control bg-ink px-2.5 text-meta font-semibold text-card shadow-raised before:absolute before:right-full before:top-1/2 before:-translate-y-1/2 before:border-4 before:border-transparent before:border-r-ink pointer-fine:group-hover:flex group-focus-visible:flex full-side:!hidden"
      >{{ LABEL }}</span
    >
  </button>
</template>
