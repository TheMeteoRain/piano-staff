<script setup lang="ts">
// The alphabet along a long list's side, sorted by title or composer:
// touching a letter, or sliding along them, goes to the first piece under it.
// It is as wide as the page's margin, so it covers no row.
import { computed } from 'nativescript-vue'
import { Utils, type TouchGestureEventData, type View } from '@nativescript/core'

const props = defineProps<{
  /** the letter each piece files under, in the list's order */
  letters: string[]
}>()
const emit = defineEmits<{ jump: [at: number] }>()

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
const starts = computed(() => {
  const first = new Map<string, number>()
  props.letters.forEach((l, i) => first.has(l) || first.set(l, i))
  return first
})
let last: string | undefined
function onTouch(e: TouchGestureEventData) {
  if (e.action === 'up' || e.action === 'cancel') return void (last = undefined)
  const height = Utils.layout.toDeviceIndependentPixels(
    (e.object as View).getMeasuredHeight(),
  )
  const letter = ALPHABET[Math.floor((e.getY() / height) * ALPHABET.length)]
  if (!letter || letter === last) return
  last = letter
  const at = starts.value.get(letter)
  if (at !== undefined) emit('jump', at)
}
</script>

<template>
  <StackLayout class="letter-strip" accessibilityLabel="Jump to a letter" @touch="onTouch">
    <Label
      v-for="letter in ALPHABET"
      :key="letter"
      :text="letter"
      accessibilityRole="button"
      :accessibilityState="starts.has(letter) ? undefined : 'disabled'"
      :class="['letter-strip-one', { off: !starts.has(letter) }]"
    />
  </StackLayout>
</template>

<style>
.letter-strip {
  width: 16;
  horizontal-align: right;
  vertical-align: center;
}
.letter-strip-one {
  height: 17;
  text-align: center;
  font-family: Figtree-SemiBold;
  font-size: 11;
  color: var(--accent);
}
.letter-strip-one.off {
  opacity: 0.4;
  color: var(--ink-2);
}
</style>
