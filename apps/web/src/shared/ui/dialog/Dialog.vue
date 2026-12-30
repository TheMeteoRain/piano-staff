<script setup lang="ts">
// A modal dialog (shadcn-vue Dialog on Reka UI, restyled to DESIGN.md): card,
// 12px corners, Raised shadow, at most 760px wide (48px from the screen edges
// from rail width up, so 738 on a portrait tablet), scrim behind. Header with
// the title, after a back button with `onBack`, and a close button (44px on touch), the body in the default
// slot (the `dialog` container, for content that lays out by its width),
// actions in the `footer` slot (in a narrow window its note takes a row of
// its own), `width` a narrower maximum. Escape,
// the close button and the scrim close it, unless `required`: then it has no
// close button and only its actions close it, or `stay`: then a press on
// the scrim leaves it open.
import {
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { computed } from 'vue'
import { Icon } from '@/shared/ui/icon'
import { RAIL_WIDTH, useShellWidth } from '@/shared/lib/shell'

defineProps<{
  title: string
  /** narrower than the 760px maximum */
  width?: number
  /** one of its actions is needed to close it */
  required?: boolean
  /** a press outside doesn't close it: it holds work */
  stay?: boolean
  /** goes back to what was open before it */
  onBack?: () => void
}>()
const open = defineModel<boolean>('open', { required: true })
const shellWidth = useShellWidth()
const wide = computed(() => shellWidth.value >= RAIL_WIDTH)
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay
        class="fixed inset-0 z-50 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
      />
      <DialogContent
        :aria-describedby="undefined"
        :data-stays="required || undefined"
        @escape-key-down="required && $event.preventDefault()"
        @interact-outside="(required || stay) && $event.preventDefault()"
        :class="wide ? 'w-[calc(100%-96px)]' : 'w-[calc(100%-32px)]'"
        :style="width ? { maxWidth: `${width}px` } : undefined"
        class="fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-32px)] max-w-[760px] flex-col overflow-hidden rounded-card border border-hair bg-card text-ink shadow-raised outline-none data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in"
      >
        <header class="flex min-h-[58px] items-center gap-3 pt-[18px] pr-[18px] pl-6">
          <button
            v-if="onBack"
            type="button"
            aria-label="Back"
            class="-mr-1.5 -ml-3 grid size-10 shrink-0 place-items-center rounded-control text-ink-2 pointer-coarse:size-11 transition-colors duration-150 pointer-fine:hover:bg-accent-soft pointer-fine:hover:text-ink active:bg-accent-soft active:text-accent"
            @click="onBack"
          >
            <Icon name="chevron-left" :size="20" />
          </button>
          <DialogTitle
            class="min-w-0 flex-1 text-[20px] leading-[1.2] font-bold tracking-[-0.015em]"
          >
            {{ title }}
          </DialogTitle>
          <DialogClose
            v-if="!required"
            aria-label="Close"
            class="grid size-10 shrink-0 place-items-center rounded-control text-ink-2 pointer-coarse:size-11 transition-colors duration-150 pointer-fine:hover:bg-accent-soft pointer-fine:hover:text-ink active:bg-accent-soft active:text-accent"
          >
            <Icon name="x" :size="20" />
          </DialogClose>
        </header>
        <div class="@container/dialog min-h-0 overflow-y-auto px-6 pt-4 pb-5 text-body">
          <slot />
        </div>
        <footer
          v-if="$slots.footer"
          class="flex flex-wrap items-center justify-end gap-2.5 border-t border-hair px-6 py-3.5 max-[699px]:[&>p]:basis-full"
        >
          <slot name="footer" />
        </footer>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
