<script setup lang="ts">
// The review bar after Play it in's Stop (DESIGN.md, Score editor › Play it
// in; Penpot `Desktop / Editor · play it in · review`): a 48px card
// floating above the draft as the selection bar does: "Played in", Snap to
// Eighth | 16th | Triplets (the draft is drawn again on the grid chosen),
// Listen, Try again and Keep (Enter). It is the content of the PopoverRoot
// the page puts round the music, anchored to the draft's first line, and
// never takes the keyboard's focus on its own.
import { PopoverContent, PopoverPortal } from 'reka-ui'
import type { SnapTo } from '@piano-staff/core/score-edit'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'

defineProps<{ listening: boolean }>()
const emit = defineEmits<{ listen: []; again: []; keep: [] }>()
const snap = defineModel<SnapTo>('snap', { required: true })
const SNAPS = [
  { value: 'eighth', label: 'Eighth' },
  { value: '16th', label: '16th' },
  { value: 'triplets', label: 'Triplets' },
]
</script>

<template>
  <PopoverPortal>
    <PopoverContent
      side="top"
      align="start"
      :side-offset="30"
      :align-offset="-2"
      :collision-padding="{ top: 140, bottom: 168, left: 16, right: 16 }"
      :trap-focus="false"
      role="toolbar"
      aria-label="Played in"
      data-selection-bar
      class="z-40 flex h-12 max-w-[calc(100vw-32px)] items-center gap-2 overflow-x-auto rounded-card border border-hair bg-card px-3.5 text-ink shadow-raised outline-none [scrollbar-width:none] *:shrink-0"
      data-testid="review-bar"
      @open-auto-focus.prevent
      @close-auto-focus.prevent
      @interact-outside.prevent
    >
      <span class="text-meta font-bold">Played in</span>
      <span class="text-meta text-ink-2">Snap to</span>
      <SegmentedControl
        :model-value="snap"
        :items="SNAPS"
        aria-label="Snap to"
        @update:model-value="snap = $event as SnapTo"
      />
      <span class="mx-1 h-[22px] w-px bg-hair" aria-hidden="true" />
      <button
        type="button"
        :aria-pressed="listening"
        :class="[
          'flex h-[34px] items-center gap-1.5 rounded-sm px-2.5 text-meta font-semibold transition-colors duration-150',
          listening ? 'bg-accent-soft text-accent' : 'text-ink pointer-fine:hover:bg-accent-soft',
        ]"
        data-testid="review-listen"
        @click="emit('listen')"
      >
        <Icon :name="listening ? 'pause' : 'play'" :size="12" fill="currentColor" />
        {{ listening ? 'Stop' : 'Listen' }}
      </button>
      <Button kind="ghost" size="sm" icon="rotate-ccw" label="Try again" @press="emit('again')" />
      <Button size="sm" label="Keep" data-testid="review-keep" @press="emit('keep')" />
    </PopoverContent>
  </PopoverPortal>
</template>
