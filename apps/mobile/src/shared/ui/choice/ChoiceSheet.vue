<script setup lang="ts">
// Choices in a bottom sheet (FEATURES.md › Organising the Library › Phone),
// as on the web phone: the title and an optional line under it, then 52pt
// rows. With `boxes` each row leads with a 22pt checkbox (on, off, or mixed
// with a dash: a checklist, each tap applied at once); otherwise the chosen
// row ends with a check and a tap closes the sheet.
import { BottomSheet } from '../bottom-sheet'
import { Icon } from '../icon'
import type { Choice } from './types'

defineProps<{
  title?: string
  subtitle?: string
  items: Choice[]
  boxes?: boolean
}>()
const open = defineModel<boolean>('open', { required: true })

function run(item: Choice) {
  if (item.disabled) return
  if (!item.keepOpen) open.value = false
  item.run()
}
const state = (item: Choice) =>
  item.checked === 'mixed' ? 'mixed' : item.checked ? 'checked' : 'unchecked'
</script>

<template>
  <BottomSheet v-model:open="open">
    <StackLayout>
      <Label v-if="title" :text="title" textWrap="true" class="choice-title" />
      <Label
        v-if="subtitle"
        :text="subtitle"
        textWrap="true"
        class="choice-subtitle"
      />
      <GridLayout
        v-for="item in items"
        :key="item.label"
        columns="auto, *, auto"
        :class="['choice-row', { 'choice-group': item.group, 'choice-off': item.disabled }]"
        accessible="true"
        :accessibilityRole="
          item.checked === undefined ? 'button' : boxes ? 'checkbox' : 'radioButton'
        "
        :accessibilityLabel="item.label"
        :accessibilityState="item.checked === undefined ? undefined : state(item)"
        @tap="run(item)"
      >
        <GridLayout
          v-if="boxes && item.checked !== undefined"
          col="0"
          :class="['choice-box', { on: !!item.checked }]"
        >
          <Icon
            v-if="item.checked"
            :name="item.checked === 'mixed' ? 'minus' : 'check'"
            :size="16"
            class="choice-box-glyph"
          />
        </GridLayout>
        <Icon
          v-else-if="item.icon"
          col="0"
          :name="item.icon"
          :size="18"
          class="choice-icon"
        />
        <StackLayout col="1" class="choice-text">
          <Label :text="item.label" textWrap="true" class="choice-label" />
          <Label
            v-if="item.hint"
            :text="item.hint"
            textWrap="true"
            class="choice-hint"
          />
        </StackLayout>
        <Icon
          v-if="!boxes && item.checked === true"
          col="2"
          name="check"
          :size="18"
          class="choice-check"
        />
      </GridLayout>
    </StackLayout>
  </BottomSheet>
</template>

<style>
.choice-title {
  margin-bottom: 8;
  font-family: Figtree-Bold;
  font-size: 16;
  color: var(--ink);
}
.choice-subtitle {
  margin: -4 0 8 0;
  font-size: 13;
  color: var(--ink-2);
}
.choice-row {
  min-height: 52;
  padding: 0 4;
}
.choice-off {
  opacity: 0.4;
}
.choice-group {
  margin-top: 4;
  padding-top: 4;
  border-top-width: 1;
  border-color: var(--hair);
}
.choice-box {
  width: 22;
  height: 22;
  margin-right: 16;
  border-radius: 6;
  border-width: 1.5;
  border-color: var(--hair-strong);
  background-color: var(--card);
  vertical-align: center;
}
.choice-box.on {
  border-width: 0;
  background-color: var(--accent);
}
.choice-box-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--on-accent);
}
.choice-icon {
  width: 22;
  margin-right: 16;
  text-align: center;
  vertical-align: center;
  color: var(--ink-2);
}
.choice-text {
  vertical-align: center;
}
.choice-label {
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink);
}
.choice-hint {
  font-size: 13;
  color: var(--ink-2);
}
.choice-check {
  margin-left: 12;
  vertical-align: center;
  color: var(--accent);
}
</style>
