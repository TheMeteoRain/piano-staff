<script setup lang="ts">
// The Maestros to pick from, as a listbox, newest first: each row its name
// and best-for line, the newest with a Default tag, and a check before the
// chosen one. One that is still to come stands above them with a TBA tag and
// can't be picked. Arrow keys move, Enter or Space picks.
import { ListboxContent, ListboxItem, ListboxItemIndicator, ListboxRoot } from 'reka-ui'
import { maestroName, type Maestro } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{
  maestros: readonly Maestro[]
  /** the number of one that isn't out yet */
  coming?: number
  chosen: number
}>()
const emit = defineEmits<{ pick: [maestro: number] }>()

const rows = [
  ...(props.coming ? [{ number: props.coming, line: 'To be announced', tag: 'TBA', coming: true }] : []),
  ...props.maestros
    .slice()
    .sort((a, b) => b.number - a.number)
    .map((m) => ({ number: m.number, line: m.bestFor, tag: m.isDefault ? 'Default' : undefined, coming: false })),
]
</script>

<template>
  <ListboxRoot
    :model-value="chosen"
    class="overflow-y-auto outline-none"
  >
    <!-- a mouse press on a row picks it rather than starting a sheet swipe -->
    <ListboxContent aria-label="Maestros" data-reka-swipe-ignore>
      <ListboxItem
        v-for="row in rows"
        :key="row.number"
        :value="row.number"
        :disabled="row.coming"
        :aria-disabled="row.coming || undefined"
        @select="!row.coming && emit('pick', row.number)"
        :class="[
          'group flex min-h-14 items-center gap-2 rounded-control py-2 pr-3 pl-1 outline-none pointer-coarse:py-2.5',
          row.coming ? 'cursor-default' : 'cursor-pointer pointer-fine:hover:bg-accent-soft focus-visible:bg-accent-soft',
        ]"
      >
        <span class="grid w-7 shrink-0 place-items-center text-accent">
          <ListboxItemIndicator><Icon name="check" :size="16" /></ListboxItemIndicator>
        </span>
        <span class="min-w-0 flex-1">
          <span
            :class="[
              'block text-body font-semibold group-data-[state=checked]:text-accent pointer-coarse:text-title',
              row.coming ? 'text-ink-2' : 'text-ink',
            ]"
            >{{ maestroName(row.number)
            }}<span
              v-if="row.tag"
              class="ml-2 inline-block rounded-sm border border-hair bg-thumb px-1.5 align-[2px] text-label font-semibold text-ink-2"
              >{{ row.tag }}</span
            ></span
          >
          <span class="mt-0.5 block text-meta text-ink-2">{{ row.line }}</span>
        </span>
      </ListboxItem>
    </ListboxContent>
  </ListboxRoot>
</template>
