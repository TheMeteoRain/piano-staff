<script lang="ts">
import type { SelectionAction } from './SelectionBar.vue'

/** A row of the selection's More menu. */
export type SelectionRow =
  | {
      label: string
      keys?: string
      action: SelectionAction
      disabled?: boolean
      warn?: boolean
    }
  | 'divider'
</script>

<script setup lang="ts">
// The selection bar's More: a 260px card menu with each action's keys,
// Delete in ember, from its trigger in the default slot.
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from 'reka-ui'

withDefaults(
  defineProps<{
    rows: SelectionRow[]
    side?: 'top' | 'bottom'
    /** the room it keeps from the window's edges */
    collision:
      number | { top: number; bottom: number; left: number; right: number }
  }>(),
  { side: 'bottom' },
)
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ act: [action: SelectionAction] }>()

const KBD =
  'inline-flex h-5 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold whitespace-nowrap text-ink-2'
const ROW =
  'flex h-9 cursor-pointer items-center justify-between gap-3 rounded-control px-2.5 text-control font-medium outline-none data-disabled:cursor-default data-disabled:opacity-40 pointer-coarse:h-11'
const ROW_INK = `${ROW} text-ink data-highlighted:bg-accent-soft data-highlighted:text-accent`
const ROW_WARN = `${ROW} text-warn data-highlighted:bg-warn-soft`
</script>

<template>
  <DropdownMenuRoot v-model:open="open" :modal="false">
    <DropdownMenuTrigger as-child><slot /></DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        :side="side"
        align="end"
        :side-offset="8"
        :collision-padding="collision"
        class="z-50 flex w-[260px] flex-col rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
      >
        <template v-for="(row, i) in rows" :key="i">
          <DropdownMenuSeparator
            v-if="row === 'divider'"
            class="my-1 h-px bg-hair"
          />
          <DropdownMenuItem
            v-else
            :disabled="row.disabled"
            :class="row.warn ? ROW_WARN : ROW_INK"
            @select="emit('act', row.action)"
          >
            {{ row.label }} <kbd :class="KBD">{{ row.keys }}</kbd>
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
