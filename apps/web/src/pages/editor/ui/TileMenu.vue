<script setup lang="ts">
// A selection-bar action that opens a menu of tiles (DESIGN.md, Score editor
// › Selection): the dynamics, articulation and hairpin menus. The action
// shows a sample of its marks and a chevron; open, it takes the wash. The
// menu is a card of 52×40 tiles, four to a row, the current marks in the
// accent wash with an accent border, over an optional line. It opens 8px
// under the action, or above it where the input panel would cover it; ← →
// choose, Enter adds, Esc closes. In the docked bar (`docked`) the action
// fills its 44px cell and the menu opens above the bar; on a phone it is a
// bottom sheet of 44px tiles, six to a row.
import { computed } from 'vue'
import {
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  ToolbarButton,
  ToolbarRoot,
} from 'reka-ui'
import { useOnPhone } from '@/shared/lib/on-phone'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'
import MarkGlyph from './MarkGlyph.vue'

const props = defineProps<{
  /** the action's accessible name ("Dynamics") */
  label: string
  /** the mark the action shows */
  sample: string
  tiles: { mark: string; label: string }[]
  current: string[]
  line?: string
  /** in the docked bar */
  docked?: boolean
}>()
const open = defineModel<boolean>('open', { required: true })
const onPhone = useOnPhone()
const sheet = computed(() => !!props.docked && onPhone.value)
const emit = defineEmits<{ choose: [mark: string] }>()

// the input panel and the space around it, which a menu never covers
const COLLISION = { top: 140, bottom: 168, left: 16, right: 16 }

function choose(mark: string) {
  open.value = false
  emit('choose', mark)
}
const TRIGGER =
  'flex items-center gap-1.5 rounded-sm text-ink transition-colors duration-150 data-[state=open]:bg-accent-soft data-[state=open]:text-accent pointer-fine:hover:bg-accent-soft'
const glyphScale = (mark: string, small: number, large: number) =>
  mark.endsWith('cendo') ? small : large
const columns = () => Math.min(props.tiles.length, sheet.value ? 6 : 4)
</script>

<template>
  <PopoverRoot v-if="!sheet" v-model:open="open">
    <PopoverTrigger
      :aria-label="label"
      :class="[TRIGGER, docked ? 'h-11 justify-center' : 'h-[34px] px-2.5 pointer-coarse:h-11']"
      :data-testid="`menu-${label.toLowerCase()}`"
    >
      <span class="grid h-6 min-w-[18px] place-items-center">
        <MarkGlyph :mark="sample" :scale="glyphScale(sample, 28, 34)" />
      </span>
      <Icon name="chevron-down" :size="14" class="text-ink-2" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        :side="docked ? 'top' : 'bottom'"
        align="start"
        :side-offset="8"
        :collision-padding="docked ? 16 : COLLISION"
        :aria-label="label"
        class="z-50 rounded-card border border-hair bg-card p-2 text-ink shadow-raised outline-none data-[state=open]:animate-pop-in"
      >
        <ToolbarRoot
          loop
          :aria-label="label"
          class="grid gap-1"
          :style="{ gridTemplateColumns: `repeat(${columns()}, 52px)` }"
        >
          <ToolbarButton
            v-for="tile in tiles"
            :key="tile.mark"
            :aria-label="tile.label"
            :aria-pressed="current.includes(tile.mark)"
            :class="[
              'grid h-10 w-[52px] place-items-center rounded-sm border transition-colors duration-150 pointer-coarse:h-11',
              current.includes(tile.mark)
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-hair bg-thumb text-ink pointer-fine:hover:border-hair-strong pointer-fine:hover:bg-card-hover',
            ]"
            @click="choose(tile.mark)"
          >
            <MarkGlyph
              :mark="tile.mark"
              :scale="glyphScale(tile.mark, 28, 36)"
            />
          </ToolbarButton>
        </ToolbarRoot>
        <p
          v-if="line"
          class="mt-2 max-w-[220px] px-0.5 text-label font-normal text-ink-2"
        >
          {{ line }}
        </p>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
  <template v-else>
    <button
      type="button"
      :aria-label="label"
      :data-state="open ? 'open' : 'closed'"
      :class="`${TRIGGER} h-11 justify-center`"
      :data-testid="`menu-${label.toLowerCase()}`"
      @click="open = true"
    >
      <span class="grid h-6 min-w-[18px] place-items-center">
        <MarkGlyph :mark="sample" :scale="glyphScale(sample, 28, 34)" />
      </span>
      <Icon name="chevron-down" :size="14" class="text-ink-2" />
    </button>
    <BottomSheet
      v-model:open="open"
      :title="label"
      title-class="mb-3 text-title font-bold"
    >
      <ToolbarRoot
        loop
        :aria-label="label"
        class="grid gap-1.5"
        :style="{ gridTemplateColumns: `repeat(${columns()}, minmax(0, 1fr))` }"
      >
        <ToolbarButton
          v-for="tile in tiles"
          :key="tile.mark"
          :aria-label="tile.label"
          :aria-pressed="current.includes(tile.mark)"
          :class="[
            'grid h-11 place-items-center rounded-sm border transition-colors duration-150',
            current.includes(tile.mark)
              ? 'border-accent bg-accent-soft text-accent'
              : 'border-hair bg-thumb text-ink',
          ]"
          @click="choose(tile.mark)"
        >
          <MarkGlyph :mark="tile.mark" :scale="glyphScale(tile.mark, 28, 36)" />
        </ToolbarButton>
      </ToolbarRoot>
      <p v-if="line" class="mt-3 text-meta text-ink-2">{{ line }}</p>
    </BottomSheet>
  </template>
</template>
