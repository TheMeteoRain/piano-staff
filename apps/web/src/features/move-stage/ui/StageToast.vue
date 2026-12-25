<script setup lang="ts">
// The toast after moving pieces between stages: "Minuet in G moved to Done"
// with Undo (also after adding pieces to a collection and after deleting),
// for 4 s (held while the pointer or focus is on it, so Undo
// stays reachable). A screen reader reads it without focus moving. The
// page places it.
import { onBeforeUnmount, ref, watch } from 'vue'
import { Icon } from '@/shared/ui/icon'
import { TOAST_MS, useStageToast } from '../model/stage'

const toast = useStageToast()
const held = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function arm() {
  clearTimeout(timer)
  if (toast.value && !held.value)
    timer = setTimeout(() => (toast.value = undefined), TOAST_MS)
}
// a held toast taken away (Undo) never hears the pointer leave in WebKit
watch(toast, () => (held.value = false))
watch([toast, held], arm, { immediate: true })
onBeforeUnmount(() => {
  clearTimeout(timer)
  toast.value = undefined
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
        v-if="toast"
        :key="toast.key"
        data-testid="stage-toast"
        class="flex min-h-11 items-center gap-2.5 rounded-card border border-hair bg-card py-1 ps-3.5 pe-1 shadow-raised"
        @pointerenter="held = true"
        @pointerleave="held = false"
        @focusin="held = true"
        @focusout="held = false"
      >
        <Icon :name="toast.icon ?? 'folder-input'" :size="16" class="shrink-0 text-accent" />
        <span class="min-w-0 text-control font-semibold break-words text-ink"
          >{{ toast.message }}</span
        >
        <button
          type="button"
          class="h-11 shrink-0 rounded-control px-3 text-control font-semibold text-accent pointer-fine:hover:bg-accent-soft pointer-fine:h-9"
          @click="toast.undo()"
        >
          Undo
        </button>
      </div>
    </Transition>
  </div>
</template>
