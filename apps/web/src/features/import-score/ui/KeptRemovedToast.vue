<script setup lang="ts">
// The toast after removing a kept reading that couldn't carry on:
// "Transcribing 4 photos removed" with Undo, for 4 s (held while the pointer
// or focus is on it), as the stage toast. The reading is removed
// from the device once it times out, or when the page goes. The page places
// it.
import { onBeforeUnmount, ref, watch } from 'vue'
import { countLabel } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import { useWaitingReading } from '../model/photos'

const TOAST_MS = 4000
const { removed } = useWaitingReading()
const held = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function arm() {
  clearTimeout(timer)
  if (removed.value && !held.value) timer = setTimeout(() => removed.value?.done(), TOAST_MS)
}
watch([removed, held], arm, { immediate: true })
onBeforeUnmount(() => {
  clearTimeout(timer)
  removed.value?.done()
})
</script>

<template>
  <!-- a polite live region, not role=status: the pages keep their own -->
  <div aria-live="polite">
    <Transition
      enter-from-class="translate-y-1 opacity-0"
      leave-to-class="opacity-0"
      enter-active-class="transition-[opacity,translate] duration-150 ease-[cubic-bezier(.2,.8,.2,1)]"
      leave-active-class="transition-opacity duration-150 ease-in"
    >
      <div
        v-if="removed"
        data-testid="kept-removed-toast"
        class="flex min-h-11 items-center gap-2.5 rounded-card border border-hair bg-card py-1 ps-3.5 pe-1 shadow-raised"
        @pointerenter="held = true"
        @pointerleave="held = false"
        @focusin="held = true"
        @focusout="held = false"
      >
        <Icon name="check" :size="16" class="shrink-0 text-accent" />
        <span class="min-w-0 text-control font-semibold break-words text-ink"
          >Transcribing {{ countLabel(removed.source) }} removed</span
        >
        <button
          type="button"
          class="h-11 shrink-0 rounded-control px-3 text-control font-semibold text-accent pointer-fine:hover:bg-accent-soft pointer-fine:h-9"
          @click="removed.undo()"
        >
          Undo
        </button>
      </div>
    </Transition>
  </div>
</template>
