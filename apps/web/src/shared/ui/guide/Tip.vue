<script setup lang="ts">
// A helper tip (DESIGN.md, Helper guides › Tip): a 300px card with a 12px
// pointer, 14px under the control it is about, which takes a 2px accent
// ring. One short paragraph (the default slot: its first clause in <strong>
// reads 600 ink, the rest ink-2), Got it, and at most one action that does
// the thing. Shown while `target` is set; Got it, Escape and using the
// control dismiss it. It never takes focus (the control keeps it) and is
// read as a polite status.
import {
  PopoverAnchor,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
} from 'reka-ui'
import { onBeforeUnmount, watch } from 'vue'
import { Button } from '@/shared/ui/button'

const props = defineProps<{
  /** the control the tip points at */
  target?: HTMLElement
  /** the one action that does the thing ("Turn it on") */
  action?: string
}>()
const emit = defineEmits<{ dismiss: []; action: [] }>()

// the ring on the control, and using the control dismisses the tip
const used = () => emit('dismiss')
function unhook(target?: HTMLElement) {
  target?.removeAttribute('data-tip-target')
  target?.removeEventListener('click', used)
}
watch(
  () => props.target,
  (target, before) => {
    unhook(before)
    target?.setAttribute('data-tip-target', '')
    target?.addEventListener('click', used)
  },
  { immediate: true },
)
onBeforeUnmount(() => unhook(props.target))
</script>

<template>
  <PopoverRoot :open="!!target" @update:open="(v) => !v && emit('dismiss')">
    <PopoverAnchor v-if="target" :reference="target" />
    <PopoverPortal>
      <!-- shortcut: the pointer sits 24px from the card's start, under a
           control at least 48px wide; centre it on the control when a tip
           points at a narrower one -->
      <PopoverContent
        side="bottom"
        align="start"
        :side-offset="14"
        :collision-padding="16"
        class="z-40 w-[300px] rounded-card border border-hair bg-card px-3.5 py-3 text-ink shadow-raised outline-none data-[state=open]:animate-pop-in"
        @open-auto-focus.prevent
        @close-auto-focus.prevent
        @interact-outside.prevent
      >
        <span
          aria-hidden="true"
          class="absolute -top-1.5 left-6 size-3 rotate-45 border-t border-l border-hair bg-card"
        />
        <!-- Reka names the card a dialog; what it says is a polite status -->
        <div role="status">
          <p
            class="text-control leading-[1.45] text-ink-2 [&_strong]:font-semibold [&_strong]:text-ink"
          >
            <slot />
          </p>
          <div class="mt-2 flex justify-end gap-2">
            <Button
              kind="ghost"
              size="sm"
              label="Got it"
              @press="emit('dismiss')"
            />
            <Button
              v-if="action"
              size="sm"
              :label="action"
              @press="emit('action')"
            />
          </div>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
