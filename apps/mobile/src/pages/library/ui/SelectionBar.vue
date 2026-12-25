<script setup lang="ts">
// The bar while choosing pieces (FEATURES.md › Organising the Library ›
// Adding several), as on the web phone: across the column 12pt above the
// tab bar, "2 selected", then Move, Add to… and Export… (ghosts, 36pt),
// and a 44pt bin for Delete, each off with nothing chosen; Move's and Add to…'s choices open in
// sheets, Export… opens the export sheet. Choosing pieces to add to a
// collection (`addTo`, its name), the bar has the one primary Add to
// Recital in May.
import { computed } from 'nativescript-vue'
import { Screen } from '@nativescript/core'
import { Button } from '@/shared/ui/button'

const props = defineProps<{ count: number; addTo?: string }>()
const emit = defineEmits<{
  stage: []
  collect: []
  export: []
  add: []
  delete: []
}>()
// the count alone where "2 selected" has no room beside the actions
const countLine = computed(() =>
  !props.addTo && Screen.mainScreen.widthDIPs < (props.count > 9 ? 430 : 380)
    ? String(props.count)
    : `${props.count} selected`,
)
</script>

<template>
  <GridLayout
    columns="*, auto, auto, auto, auto"
    class="selection-bar"
    accessibilityLabel="Chosen pieces"
  >
    <Label
      col="0"
      :text="countLine"
      :accessibilityLabel="`${count} selected`"
      class="selection-count"
      accessibilityLiveRegion="1"
    />
    <Button
      v-if="addTo"
      col="1"
      colSpan="4"
      size="sm"
      :label="`Add to ${addTo}`"
      :disabled="count === 0"
      class="selection-add"
      @press="emit('add')"
    />
    <template v-else>
      <Button
        col="1"
        kind="ghost"
        size="sm"
        label="Move"
        :disabled="count === 0"
        class="selection-button"
        @press="emit('stage')"
      />
      <Button
        col="2"
        kind="ghost"
        size="sm"
        label="Add to…"
        :disabled="count === 0"
        class="selection-button"
        @press="emit('collect')"
      />
      <Button
        col="3"
        kind="ghost"
        size="sm"
        label="Export…"
        :disabled="count === 0"
        class="selection-button"
        @press="emit('export')"
      />
      <Button
        col="4"
        kind="icon"
        size="touch"
        icon="trash-2"
        label="Delete"
        :disabled="count === 0"
        class="selection-delete"
        @press="emit('delete')"
      />
    </template>
  </GridLayout>
</template>

<style>
.selection-bar {
  height: 56;
  margin: 0 16 12 16;
  padding: 0 8 0 16;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.selection-count {
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.selection-button {
  margin-left: 6;
  padding: 0 8;
}
.selection-delete {
  margin-left: 6;
}
.selection-delete .btn-glyph {
  color: var(--warn);
}
.selection-add {
  margin-left: 8;
  padding: 0 12;
  max-width: 220;
}
</style>
