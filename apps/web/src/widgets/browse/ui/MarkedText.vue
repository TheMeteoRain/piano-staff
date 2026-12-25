<script setup lang="ts">
// A title or a name with what the search found in it marked.
import { computed } from 'vue'
import { marked } from '@piano-staff/core'

const props = defineProps<{ text: string; words: string[] }>()
const parts = computed(() =>
  props.words.length ? marked(props.text, props.words) : [{ text: props.text, hit: false }],
)
</script>

<template>
  <template v-for="(part, i) in parts" :key="i"
    ><mark
      v-if="part.hit"
      class="rounded-[2px] bg-accent-soft-solid font-semibold text-accent"
      >{{ part.text }}</mark
    ><template v-else>{{ part.text }}</template></template
  >
</template>
