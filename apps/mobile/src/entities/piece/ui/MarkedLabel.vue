<script setup lang="ts">
// A line of text with what the search found in it marked. The label is made
// again for another search, as a text's spans can't be put in order.
import { computed } from 'nativescript-vue'
import { marked } from '@piano-staff/core'

const props = withDefaults(defineProps<{ text: string; words?: string[] }>(), {
  words: () => [],
})
const parts = computed(() =>
  props.words.length ? marked(props.text, props.words) : [],
)
</script>

<template>
  <Label
    v-if="parts.some((p) => p.hit)"
    :key="parts.map((p) => p.text).join('|')"
  >
    <FormattedString>
      <Span
        v-for="(part, i) in parts"
        :key="i"
        :text="part.text"
        :class="{ 'marked-hit': part.hit }"
      />
    </FormattedString>
  </Label>
  <Label v-else :text="text" />
</template>

<style>
.marked-hit {
  font-family: Figtree-SemiBold;
  color: var(--accent);
  background-color: var(--accent-soft-solid);
}
</style>
