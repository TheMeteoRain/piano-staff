<script setup lang="ts">
// Stands in for a BrowseView while its pieces are read (DESIGN.md, Waiting):
// the search, the tools and a list in the learner's look, as many tiles as
// there is room for. The page shows it with useWaitShown, so a quick read
// never flashes it.
import { usePreference } from '@/shared/lib/preferences'

const look = usePreference('browseLook')
const BAR = 'rounded-xs bg-track'
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <p role="status" class="sr-only">Loading pieces</p>
    <div aria-hidden="true" class="flex min-h-0 flex-1 animate-pulse flex-col">
      <div class="h-12 shrink-0 rounded-control bg-track" />
      <div class="my-3.5 flex h-[38px] shrink-0 justify-between gap-4 pointer-coarse:h-[50px]">
        <div class="w-[330px] rounded-control bg-track" />
        <div class="w-32 rounded-control bg-track" />
      </div>
      <div
        data-testid="skeleton-list"
        class="grid h-0 min-h-[300px] flex-1 content-start overflow-hidden rounded-card border border-hair bg-card"
        :class="
          look === 'names'
            ? 'grid-cols-1'
            : look === 'pages'
              ? 'grid-cols-[repeat(auto-fill,minmax(176px,1fr))]'
              : 'grid-cols-[repeat(auto-fill,minmax(270px,1fr))]'
        "
      >
        <template v-for="n in 24" :key="n">
          <div v-if="look === 'names'" class="flex h-11 items-center gap-4 border-b border-hair px-4">
            <div :class="BAR" class="size-6" />
            <div :class="BAR" class="h-3.5 w-1/3" />
            <div :class="BAR" class="h-3 w-1/5" />
          </div>
          <div v-else-if="look === 'pages'" class="h-[268px] p-2">
            <div class="mx-auto h-[216px] w-[162px] max-w-full rounded-xs bg-track" />
            <div :class="BAR" class="mx-0.5 mt-3 h-3 w-1/2" />
          </div>
          <div v-else class="h-32 border-r border-b border-hair px-4 pt-3 pb-2">
            <div class="flex items-center gap-3">
              <div class="size-9 shrink-0 rounded-control bg-track pointer-coarse:size-11" />
              <div class="flex-1">
                <div :class="BAR" class="h-3.5 w-3/5" />
                <div :class="BAR" class="mt-2 h-3 w-2/5" />
              </div>
            </div>
            <div class="mt-2 h-12 rounded-control bg-track" />
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
