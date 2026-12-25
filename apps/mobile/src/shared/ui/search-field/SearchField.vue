<script setup lang="ts">
// The phone search field (DESIGN.md, Inputs): 44pt, card fill, hairline,
// leading search icon; the accent border while focused and a round clear
// button once something is typed; at 40% and off while `disabled`.
import { ref } from 'nativescript-vue'
import type { PropertyChangeData } from '@nativescript/core'
import { Icon } from '../icon'

defineProps<{ modelValue: string; placeholder: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const focused = ref(false)
</script>

<template>
  <GridLayout
    columns="auto, *, auto"
    :class="['search', { 'search-focused': focused, 'search-disabled': disabled }]"
    :isEnabled="!disabled"
  >
    <Icon name="search" :size="16" col="0" class="search-glyph" />
    <TextField
      col="1"
      :text="modelValue"
      :hint="placeholder"
      :accessibilityLabel="placeholder"
      returnKeyType="search"
      autocorrect="false"
      autocapitalizationType="none"
      class="search-input"
      @textChange="
        (e: PropertyChangeData) => emit('update:modelValue', String(e.value))
      "
      @focus="focused = true"
      @blur="focused = false"
    />
    <GridLayout
      v-if="modelValue"
      col="2"
      class="search-clear-target"
      accessible="true"
      accessibilityRole="button"
      accessibilityLabel="Clear search"
      @tap="emit('update:modelValue', '')"
    >
      <GridLayout class="search-clear">
        <Icon name="x" :size="12" class="search-clear-glyph" />
      </GridLayout>
    </GridLayout>
  </GridLayout>
</template>

<style>
.search {
  height: 44;
  padding: 0 0 0 12;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.search-disabled {
  opacity: 0.4;
}
.search-focused {
  border-color: var(--accent);
}
.search-glyph {
  vertical-align: center;
  color: var(--ink);
}
.search-input {
  margin-left: 8;
  padding: 0;
  border-width: 0;
  background-color: transparent;
  vertical-align: center;
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink);
  placeholder-color: var(--ink-2);
}
.search-clear-target {
  width: 44;
  height: 44;
}
.search-clear {
  width: 24;
  height: 24;
  border-radius: 12;
  background-color: var(--track);
  horizontal-align: center;
  vertical-align: center;
}
.search-clear-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink);
}
</style>
