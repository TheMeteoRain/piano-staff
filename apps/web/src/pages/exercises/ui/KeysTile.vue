<script setup lang="ts">
// A cheat sheet's tile as a small keyboard, one octave from C4, with the
// sheet's keys lit in the right-hand colour. A picture only: the keys are
// not buttons.
import { layoutKeys } from '@/shared/ui/piano-keyboard'

defineProps<{ lit: string[] }>()
const { whites, blacks } = layoutKeys('C4', 'B4')
</script>

<template>
  <div class="relative flex gap-px" aria-hidden="true">
    <span
      v-for="k in whites"
      :key="k.id"
      :class="[
        'flex-1 rounded-b-xs border border-t-0 border-piano-key-edge',
        lit.includes(k.id)
          ? 'bg-[color-mix(in_srgb,var(--piano-lit-right)_32%,var(--piano-white-key))]'
          : 'bg-piano-white-key',
      ]"
    />
    <span
      v-for="b in blacks"
      :key="b.id"
      class="absolute top-0 h-[60%] rounded-b-xs bg-piano-black-key"
      :style="{ left: `${b.left}%`, width: `${b.width}%` }"
    />
  </div>
</template>
