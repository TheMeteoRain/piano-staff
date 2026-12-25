<script setup lang="ts">
// A desktop menu of choices (the card menu's build, DESIGN.md › Score
// editor › Opening it): the trigger in the default slot, an optional 13/600
// title, then 36px rows with an icon, the label and a check (or a dash for
// mixed) at the end, or a leading checkbox in a checklist (`boxes`). A
// checklist row keeps the menu open.
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from 'reka-ui'
import ChoiceRow from './ChoiceRow.vue'
import type { Choice } from './types'

withDefaults(
  defineProps<{
    items: Choice[]
    title?: string
    width?: number
    side?: 'top' | 'bottom'
    align?: 'start' | 'center' | 'end'
    boxes?: boolean
  }>(),
  { width: 230, side: 'bottom', align: 'end' },
)
const open = defineModel<boolean>('open', { default: false })

function select(e: Event, item: Choice) {
  if (item.keepOpen) e.preventDefault()
  item.run()
}
</script>

<template>
  <DropdownMenuRoot v-model:open="open" :modal="false">
    <DropdownMenuTrigger as-child>
      <slot />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        :side="side"
        :align="align"
        :side-offset="6"
        :collision-padding="16"
        :style="{ width: `${width}px` }"
        class="z-50 flex flex-col rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
      >
        <DropdownMenuLabel
          v-if="title"
          class="flex h-[30px] items-center px-2.5 text-meta font-semibold text-ink-2"
          >{{ title }}</DropdownMenuLabel
        >
        <template v-for="item in items" :key="item.label">
          <DropdownMenuSeparator
            v-if="item.group"
            class="mx-0 my-1 h-px bg-hair"
          />
          <DropdownMenuItem
            :role="item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
            :aria-checked="item.checked"
            class="group flex h-9 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-control font-medium text-ink outline-none data-highlighted:bg-accent-soft data-highlighted:text-accent"
            @select="select($event, item)"
          >
            <ChoiceRow :item="item" :boxes="boxes" />
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
