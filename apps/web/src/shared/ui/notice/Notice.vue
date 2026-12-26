<script setup lang="ts">
// A short message about something just done, with one action ("Undo", "See
// steps"): filled with the accent so it is noticed, for `ms` (held while the
// pointer or focus is on it, so the action stays reachable). A screen reader
// reads it without focus moving. A cross takes it away sooner, a sideways swipe
// on a touch screen. The app shell stacks them at the top left.
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Icon, type IconName } from '@/shared/ui/icon'

defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    /** nothing shows without one */
    message?: string
    /** tells one message from the next with the same words */
    id?: string | number
    icon?: IconName
    ms?: number
  }>(),
  { message: undefined, id: undefined, icon: 'check', ms: 4000 },
)
const emit = defineEmits<{ over: [] }>()

const held = ref(false)

/** how far a finger has pushed it aside, and whether it slides back */
const dx = ref(0)
const letGo = ref(false)
const SWIPED = 60
let from: number | undefined
function press(e: PointerEvent) {
  if (e.pointerType === 'mouse' || !e.isPrimary) return
  from = e.clientX
  letGo.value = false
}
function drag(e: PointerEvent) {
  if (from !== undefined && e.isPrimary) dx.value = e.clientX - from
}
async function release(e: PointerEvent) {
  if (from === undefined || !e.isPrimary) return
  from = undefined
  letGo.value = true
  if (e.type === 'pointercancel' || Math.abs(dx.value) < SWIPED) {
    dx.value = 0
    return
  }
  // on its way out in the direction of the swipe
  dx.value *= 3
  await nextTick()
  emit('over')
}

let timer: ReturnType<typeof setTimeout> | undefined
const which = () => props.id ?? props.message
// a held message taken away (Undo) never hears the pointer leave in WebKit
watch(which, () => {
  held.value = false
  dx.value = 0
  from = undefined
})
watch(
  [which, held],
  () => {
    clearTimeout(timer)
    if (props.message && !held.value)
      timer = setTimeout(() => emit('over'), props.ms)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <!-- a polite live region, not role=status: the pages keep their own -->
  <div aria-live="polite">
    <Transition
      enter-from-class="-translate-x-4 opacity-0"
      leave-to-class="opacity-0"
      enter-active-class="transition-[opacity,translate] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]"
      leave-active-class="transition-opacity duration-150 ease-in"
    >
      <div
        v-if="message"
        :key="which()"
        v-bind="$attrs"
        class="pointer-events-auto mb-2 flex touch-pan-y min-h-11 w-fit max-w-[min(440px,100%)] items-center gap-2.5 rounded-card bg-accent py-1 ps-3.5 pe-1 text-control font-semibold text-on-accent shadow-raised"
        :class="letGo && 'transition-[opacity,translate] duration-200 ease-out'"
        :style="dx ? { translate: `${dx}px` } : undefined"
        @pointerdown="press"
        @pointermove="drag"
        @pointerup="release"
        @pointercancel="release"
        @pointerenter="held = true"
        @pointerleave="held = false"
        @focusin="held = true"
        @focusout="held = false"
      >
        <span
          class="grid size-[22px] shrink-0 place-items-center rounded-full bg-on-accent text-accent"
        >
          <Icon
            :name="icon"
            :size="13"
            :stroke-width="icon === 'check' ? 3 : 2.25"
          />
        </span>
        <!-- the space keeps the action's name apart where it is read out -->
        <span class="min-w-0 py-1.5 break-words">{{ `${message} ` }}</span>
        <span
          class="shrink-0 *:flex *:h-11 *:items-center *:rounded-control *:px-3 *:underline *:underline-offset-4 *:focus-visible:outline-on-accent pointer-fine:*:h-9 pointer-fine:*:hover:no-underline"
        >
          <slot />
        </span>
        <!-- a finger swipes instead; a screen reader has the button there too -->
        <button
          type="button"
          aria-label="Dismiss"
          class="grid size-9 shrink-0 place-items-center rounded-control hover:bg-on-accent/15 focus-visible:outline-on-accent not-pointer-fine:sr-only"
          @click="emit('over')"
        >
          <Icon name="x" :size="16" />
        </button>
      </div>
    </Transition>
  </div>
</template>
