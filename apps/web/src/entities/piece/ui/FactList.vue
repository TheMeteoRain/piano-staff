<script setup lang="ts">
// What is known of a piece, in columns: always the same rows in the same
// order (core, piece-facts.ts).
import type { Fact } from '@piano-staff/core'

defineProps<{ title: string; facts: Fact[] }>()
</script>

<template>
  <dl
    :aria-label="`About ${title}`"
    class="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-x-4 gap-y-3"
  >
    <div v-for="fact in facts" :key="fact.term" class="min-w-0">
      <dt class="text-meta text-ink-2">{{ fact.term }}</dt>
      <dd
        class="text-control text-pretty break-words"
        :class="fact.value === '–' ? 'text-ink-2' : 'font-semibold text-ink'"
      >
        {{ fact.value }}
      </dd>
    </div>
  </dl>
</template>
