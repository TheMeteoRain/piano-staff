<script setup lang="ts">
// What is known of a piece, a row each: always the same rows in the same
// order, with "–" for what isn't known (core, piece-facts.ts).
import type { Fact } from '@piano-staff/core'

defineProps<{ facts: Fact[] }>()
</script>

<template>
  <StackLayout>
    <GridLayout
      v-for="(fact, i) in facts"
      :key="fact.term"
      columns="120, *"
      :class="['about-row', { 'about-next': i > 0 }]"
      accessible="true"
      :accessibilityLabel="`${fact.term}: ${fact.value === '–' ? 'not known' : fact.value}`"
    >
      <Label col="0" :text="fact.term" class="about-term" />
      <Label
        col="1"
        :text="fact.value"
        textWrap="true"
        class="about-value"
      />
    </GridLayout>
  </StackLayout>
</template>

<style>
.about-row {
  padding: 10 0;
}
.about-next {
  border-top-width: 1;
  border-color: var(--hair);
}
.about-term {
  font-size: 14;
  color: var(--ink-2);
}
.about-value {
  font-size: 15;
  color: var(--ink);
}
</style>
