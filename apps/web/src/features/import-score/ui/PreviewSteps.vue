<script setup lang="ts">
// Where the import stands while its preview shows: ✓ Read — ✓ Checked —
// Preview.
import { Icon } from '@/shared/ui/icon'
</script>

<template>
  <span class="flex items-center gap-2 font-semibold">
    <span class="flex items-center gap-1 text-ok"
      ><Icon name="check" :size="14" />Read</span
    >
    <span class="h-px w-4 bg-hair-strong" />
    <span class="flex items-center gap-1 text-ok"
      ><Icon name="check" :size="14" />Checked</span
    >
    <span class="h-px w-4 bg-hair-strong" />
    <span class="text-accent">Preview</span>
  </span>
</template>
