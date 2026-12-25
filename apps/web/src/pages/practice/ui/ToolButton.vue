<script setup lang="ts">
// A practice tool in the player bar (DESIGN.md, Player Bar and Tools): an
// icon, then an 11px label over a 14px/700 value ("Loop / 15–18"); on the
// phone a tile with the value over the label. An active tool (looping, a
// hand muted) takes the indigo wash; the open tool adds a 1px indigo ring.
// A keyboard hint (`kbd`) shows on fine pointers. Pressed (by pointer, or by
// its shortcut through `data-pressed`) it takes the wash and dips a little;
// a new value ticks in.
import { Icon, type IconName } from '@/shared/ui/icon'
import { vTick } from './tick'

defineProps<{
  icon: IconName
  label: string
  value: string
  active?: boolean
  open?: boolean
  tile?: boolean
  kbd?: string
  disabled?: boolean
}>()
const emit = defineEmits<{ press: [] }>()
</script>

<template>
  <button
    type="button"
    :disabled="disabled"
    :aria-expanded="open"
    :class="[
      'shrink-0 rounded-control transition-[color,background-color,box-shadow,scale] duration-150 disabled:opacity-40',
      active ? 'bg-accent-soft-solid text-accent' : 'text-ink',
      open && 'ring-1 ring-accent ring-inset',
      !active && 'enabled:pointer-fine:hover:bg-accent-soft',
      'enabled:active:bg-accent-soft data-pressed:bg-accent-soft enabled:active:scale-[.96] data-pressed:scale-[.96]',
      tile
        ? 'flex h-16 flex-1 flex-col items-center justify-center gap-0.5 border border-hair'
        : 'flex h-11 items-center gap-2.5 px-2.5 text-left',
      tile && active && 'border-transparent',
    ]"
    @click="emit('press')"
  >
    <Icon :name="icon" :size="tile ? 16 : 18" />
    <template v-if="tile">
      <span v-tick="value" class="text-control leading-tight font-semibold">{{
        value
      }}</span>
      <span
        :class="[
          'text-tab leading-none',
          active ? 'text-accent' : 'text-ink-2',
        ]"
        >{{ label }}</span
      >
    </template>
    <span v-else class="flex flex-col">
      <span
        :class="[
          'text-tab leading-[14px]',
          active ? 'text-accent' : 'text-ink-2',
        ]"
        >{{ label }}</span
      >
      <span
        v-tick="value"
        class="text-control leading-[18px] font-bold whitespace-nowrap"
        >{{ value }}</span
      >
    </span>
    <kbd
      v-if="kbd && !tile"
      class="hidden h-5 min-w-4 place-items-center rounded-xs border border-hair-strong bg-card px-1 font-sans text-tab font-semibold text-ink-2 pointer-fine:grid"
      >{{ kbd }}</kbd
    >
  </button>
</template>
