<script setup lang="ts">
// A segmented control (DESIGN.md, Segmented Control): a hairline card with
// 2pt padding; the selected item takes the indigo wash. Phone items are 38pt
// tall inside a 44pt control; `iconsOnly` makes 44pt-wide icon items with
// the labels as accessible names (the phone Sheet | Falling notes toggle);
// `fill` stretches it to its parent's width, the items sharing it evenly
// with less room at their sides.
import { Icon, type IconName } from '../icon'

defineProps<{
  items: { value: string; label: string; icon?: IconName }[]
  modelValue: string
  iconsOnly?: boolean
  fill?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <GridLayout
    :columns="items.map(() => (fill ? '*' : 'auto')).join(', ')"
    :class="['seg', { 'seg-fill': fill }]"
    accessibilityRole="tabGroup"
  >
    <GridLayout
      v-for="(item, i) in items"
      :key="item.value"
      :col="i"
      :class="[
        'seg-item',
        {
          'seg-selected': item.value === modelValue,
          'seg-icon-only': iconsOnly,
          'seg-item-fill': fill,
        },
      ]"
      accessible="true"
      accessibilityRole="tab"
      :accessibilityLabel="item.label"
      :accessibilityState="
        item.value === modelValue ? 'selected' : 'unselected'
      "
      @tap="emit('update:modelValue', item.value)"
    >
      <StackLayout orientation="horizontal" class="seg-content">
        <Icon
          v-if="item.icon"
          :name="item.icon"
          :size="iconsOnly ? 18 : 15"
          :class="['seg-glyph', { 'seg-glyph-gap': !iconsOnly }]"
        />
        <Label v-if="!iconsOnly" :text="item.label" class="seg-label" />
      </StackLayout>
    </GridLayout>
  </GridLayout>
</template>

<style>
.seg {
  height: 44;
  padding: 2;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  horizontal-align: left;
}
.seg-fill {
  horizontal-align: stretch;
}
.seg-content {
  horizontal-align: center;
}
.seg-item {
  height: 38;
  padding: 0 12;
  border-radius: 6;
}
.seg-item-fill {
  padding: 0 2;
}
.seg-icon-only {
  width: 44;
  padding: 0;
}
.seg-glyph,
.seg-label {
  vertical-align: center;
  color: var(--ink);
}
.seg-icon-only .seg-glyph {
  width: 44;
  text-align: center;
}
.seg-glyph-gap {
  margin-right: 6;
}
.seg-label {
  font-family: Figtree-SemiBold;
  font-size: 14;
}
.seg-selected {
  background-color: var(--accent-soft-solid);
}
.seg-selected .seg-glyph,
.seg-selected .seg-label {
  color: var(--accent);
}
</style>
