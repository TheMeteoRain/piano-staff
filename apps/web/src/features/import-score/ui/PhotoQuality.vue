<script setup lang="ts">
// A photo's quality hint, checked before reading: an ok check and the lines
// found, or an ember warning with what to do. A photo with a warning can
// still be read. A PDF page with no music is left out, which is no warning.
import { computed } from 'vue'
import type { PhotoCheck } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{ check?: PhotoCheck; leftOut?: boolean }>()

const WARNINGS = {
  blurry: 'Blurry · retake',
  'cut-off': 'Cut off at the edge',
  'no-music': 'No music found',
}
const hint = computed(() => {
  const c = props.check
  if (!c) return undefined
  if (c.warning) return { ok: false, label: WARNINGS[c.warning] }
  const n = c.lines.length
  return { ok: true, label: `${n} ${n === 1 ? 'line' : 'lines'} found` }
})
</script>

<template>
  <span v-if="leftOut" class="block text-meta text-ink-2">No music · left out</span>
  <span
    v-else-if="hint"
    :class="[
      'flex items-center gap-[5px] text-meta font-semibold',
      hint.ok ? 'text-ok' : 'text-warn',
    ]"
  >
    <Icon
      :name="hint.ok ? 'check' : 'triangle-alert'"
      :size="14"
      :stroke-width="2.2"
    />{{ hint.label }}
  </span>
  <span v-else class="flex items-center gap-[5px] text-meta text-ink-2">
    <Icon name="loader-circle" :size="14" class="animate-spin" />Checking
    photo…
  </span>
</template>
