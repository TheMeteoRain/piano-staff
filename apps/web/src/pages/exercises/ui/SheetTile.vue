<script setup lang="ts">
// A cheat sheet on the Exercises sheet, beside the theory drills: its picture
// (the circle, or a keyboard with its keys lit), its name and one line.
import { RouterLink } from 'vue-router'
import type { CheatSheet } from '@piano-staff/core'
import CircleTile from './CircleTile.vue'
import KeysTile from './KeysTile.vue'

defineProps<{ sheet: CheatSheet }>()
</script>

<template>
  <RouterLink
    :to="{ name: 'cheat-sheet', params: { sheet: sheet.id } }"
    :aria-label="`Open ${sheet.name}`"
    class="flex min-w-0 flex-col rounded-control p-2 transition-colors duration-150 pointer-fine:hover:bg-accent-soft"
  >
    <span class="block h-[74px]">
      <KeysTile v-if="sheet.tileKeys" :lit="sheet.tileKeys" class="mx-auto mt-1.5 h-[58px] max-w-[180px]" />
      <CircleTile v-else class="py-1" />
    </span>
    <span class="mt-1.5 text-title break-words text-ink">{{ sheet.name }}</span>
    <span class="text-meta break-words text-ink-2">{{ sheet.line }}</span>
  </RouterLink>
</template>
