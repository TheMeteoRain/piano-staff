<script setup lang="ts">
// The local profile's avatar: initials on the paper fill, or a generic person
// icon without them. Sizes S 22, M 32, L 56. Decorative: name the control
// that holds it.
import { Icon } from '@/shared/ui/icon'

defineProps<{ initials?: string; size: 'S' | 'M' | 'L' }>()

const SIZES = {
  S: { box: 'size-[22px] text-[9px]', icon: 13 },
  M: { box: 'size-8 text-label', icon: 18 },
  L: { box: 'size-14 text-[20px] tracking-[-0.01em]', icon: 30 },
}
</script>

<template>
  <span
    aria-hidden="true"
    :class="[
      'inline-grid shrink-0 place-items-center rounded-full border border-hair-strong bg-thumb leading-none font-bold',
      SIZES[size].box,
      initials ? 'text-ink' : 'text-ink-2',
    ]"
  >
    <template v-if="initials">{{ initials }}</template>
    <Icon v-else name="user-round" :size="SIZES[size].icon" />
  </span>
</template>
