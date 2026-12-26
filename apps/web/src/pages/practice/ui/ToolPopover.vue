<script setup lang="ts">
// A player-bar tool with its 300px popover above it (a phone opens a sheet);
// the panel is the default slot. The button pressed again closes it.
import { useTemplateRef } from 'vue'
import {
  PopoverAnchor,
  PopoverArrow,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
} from 'reka-ui'
import { ownPress } from '@/shared/lib/own-press'
import type { IconName } from '@/shared/ui/icon'
import ToolButton from './ToolButton.vue'

defineProps<{
  tool: {
    id: string
    icon: IconName
    label: string
    value: string
    active: boolean
    kbd?: string
  }
  open: boolean
  /** the narrow bar's tile */
  tile?: boolean
  /** its shortcut was pressed */
  pressed?: boolean
}>()
const emit = defineEmits<{ press: []; close: [] }>()
const button = useTemplateRef('button')
const onButton = ownPress(() => button.value?.$el)
</script>

<template>
  <PopoverRoot :open="open" @update:open="(v) => !v && open && emit('close')">
    <PopoverAnchor as-child>
      <ToolButton
        ref="button"
        :icon="tool.icon"
        :label="tool.label"
        :value="tool.value"
        :active="tool.active"
        :open="open"
        :tile="tile"
        :kbd="tool.kbd"
        :data-testid="`tool-${tool.id}`"
        :data-control="tool.id"
        :data-pressed="pressed || undefined"
        @press="emit('press')"
      />
    </PopoverAnchor>
    <PopoverPortal>
      <PopoverContent
        side="top"
        :side-offset="14"
        :collision-padding="16"
        :class="tool.id === 'metronome' ? 'w-[340px]' : 'w-[300px]'"
        class="z-40 rounded-card border border-hair bg-card p-4 text-ink shadow-raised outline-none data-[state=open]:animate-pop-in"
        @interact-outside="onButton"
      >
        <slot />
        <PopoverArrow class="fill-card stroke-hair" :width="16" :height="8" />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
