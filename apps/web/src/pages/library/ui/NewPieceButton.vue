<script setup lang="ts">
// The Library's one way to a new piece (FEATURES.md › Browsing › New piece):
// the button asks whether to import one or to write it, in a menu under it,
// or in a sheet from the + on a phone.
import { ref } from 'vue'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import { useOnPhone } from '@/shared/lib/on-phone'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'

const emit = defineEmits<{ import: []; write: [] }>()
const phone = useOnPhone()
const open = ref(false)

const WAYS = [
  {
    icon: 'download',
    label: 'Import a piece',
    hint: 'From a file, a PDF or photos of printed music',
    run: () => emit('import'),
  },
  {
    icon: 'pencil',
    label: 'Write from scratch',
    hint: 'Start with empty measures in the editor',
    run: () => emit('write'),
  },
] as const
const ROW =
  'flex w-full cursor-pointer items-center gap-3.5 rounded-control p-3 text-left text-ink outline-none'

function choose(way: (typeof WAYS)[number]) {
  open.value = false
  way.run()
}
</script>

<template>
  <!-- one tree for both, so the button stays when the window changes width -->
  <DropdownMenuRoot :open="open && !phone" :modal="false" @update:open="open = $event">
    <DropdownMenuTrigger as-child>
      <Button
        kind="primary"
        size="touch"
        icon="plus"
        label="New piece"
        class="w-11 gap-0 px-0 @rail/shell:w-auto @rail/shell:gap-2 @rail/shell:px-4 @sidebar/shell:h-10 [&>span]:sr-only @rail/shell:[&>span]:not-sr-only"
      />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="end"
        :side-offset="6"
        :collision-padding="16"
        class="z-50 w-[384px] max-w-[calc(100vw-32px)] rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
      >
        <DropdownMenuItem
          v-for="way in WAYS"
          :key="way.label"
          :class="[ROW, 'data-highlighted:bg-accent-soft']"
          @select="choose(way)"
        >
          <span class="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-accent">
            <Icon :name="way.icon" :size="20" />
          </span>
          <span>
            <span class="block text-title">{{ way.label }}</span>
            <span class="block text-meta text-ink-2">{{ way.hint }}</span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
  <BottomSheet
    v-if="phone"
    v-model:open="open"
    title="New piece"
    title-class="mb-1 text-title font-bold"
  >
    <button
      v-for="way in WAYS"
      :key="way.label"
      type="button"
      :class="[ROW, 'px-1 active:bg-accent-soft focus-visible:bg-accent-soft']"
      @click="choose(way)"
    >
      <span class="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-accent">
        <Icon :name="way.icon" :size="20" />
      </span>
      <span>
        <span class="block text-title">{{ way.label }}</span>
        <span class="block text-meta text-ink-2">{{ way.hint }}</span>
      </span>
    </button>
  </BottomSheet>
</template>
