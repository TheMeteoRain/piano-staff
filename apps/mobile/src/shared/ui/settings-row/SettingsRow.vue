<script setup lang="ts">
// One settings row, as on the web phone layout: 48pt, the label with its
// control on the right (the default slot), both centred. The control column
// is as tall as a switch, so a row with a value and chevron is as tall as a
// row with a switch and its label sits in the middle, not at the top. Its
// help line shows while a search matched it, the match on the indigo wash,
// or always on a `described` row.
// A row with `choose` is one button that opens the platform's action sheet,
// its value and a chevron on the right; `dim` fades an inactive row. Rows
// after the first in a group take the divider (`divider`).
import { computed } from 'nativescript-vue'
import type { SettingHighlight } from '@piano-staff/core'

const props = defineProps<{
  row: { label: string; help?: string; highlight?: SettingHighlight }
  divider?: boolean
  dim?: boolean
  described?: boolean
  /** the row is a button with this accessible name */
  button?: string
}>()
const emit = defineEmits<{ tap: [] }>()

const parts = (part: 'label' | 'help', text: string) => {
  const h = props.row.highlight
  return h?.in === part
    ? [text.slice(0, h.start), text.slice(h.start, h.end), text.slice(h.end)]
    : [text]
}
const help = computed(() =>
  (props.described || props.row.highlight?.in === 'help') && props.row.help
    ? parts('help', props.row.help)
    : undefined,
)
</script>

<template>
  <GridLayout
    columns="*, auto"
    :class="['settings-row', { 'row-divider': divider, 'row-dim': dim }]"
    :accessible="!!button"
    :accessibilityRole="button ? 'button' : undefined"
    :accessibilityLabel="button"
    @tap="button && emit('tap')"
  >
    <StackLayout col="0" verticalAlignment="center">
      <Label textWrap="true" class="settings-row-text">
        <FormattedString>
          <Span
            v-for="(part, i) in parts('label', row.label)"
            :key="i"
            :text="part"
            :class="{ 'settings-mark': i === 1 }"
          />
        </FormattedString>
      </Label>
      <Label v-if="help" textWrap="true" class="settings-row-help">
        <FormattedString>
          <Span
            v-for="(part, i) in help"
            :key="i"
            :text="part"
            :class="{ 'settings-mark': i === 1 }"
          />
        </FormattedString>
      </Label>
    </StackLayout>
    <StackLayout
      col="1"
      orientation="horizontal"
      verticalAlignment="center"
      class="settings-row-control"
    >
      <slot />
    </StackLayout>
  </GridLayout>
</template>

<style>
.settings-row {
  padding: 8 0;
}
.settings-row-control {
  min-height: 32;
}
.row-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.row-dim {
  opacity: 0.4;
}
.settings-row-text {
  font-size: 16;
  color: var(--ink);
}
.settings-row-help {
  margin-top: 3;
  font-size: 13;
  color: var(--ink-2);
}
.settings-mark {
  color: var(--ink);
  background-color: var(--accent-soft-solid);
}
</style>
