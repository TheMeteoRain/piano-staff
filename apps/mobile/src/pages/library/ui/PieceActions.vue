<script setup lang="ts">
// A piece's actions (Penpot `Phone / Library · piece actions`), as on the
// web phone: a bottom sheet from the row's ⋯ with the title and its meta
// line, then 52pt rows; Delete in ember. A row with choices (Move to, Add to
// collection) shows its value and a chevron and opens its own sheet of them.
import { ref } from 'nativescript-vue'
import { pieceMeta, type Piece, type PracticeRecord } from '@piano-staff/core'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { ChoiceSheet } from '@/shared/ui/choice'
import { Icon } from '@/shared/ui/icon'
import type { PieceAction } from '../model/actions'

const props = defineProps<{
  piece?: Piece
  record?: PracticeRecord
  items: PieceAction[]
}>()
const open = defineModel<boolean>('open', { required: true })
/** the label of the row whose choices are open */
const choosing = ref<string>()

function run(item: PieceAction) {
  open.value = false
  if (item.sub) choosing.value = item.label
  else item.run?.()
}
const sub = () => props.items.find((i) => i.label === choosing.value)
</script>

<template>
  <BottomSheet v-model:open="open">
    <StackLayout v-if="piece">
      <Label :text="piece.title" textWrap="true" class="actions-title" />
      <Label
        v-if="pieceMeta(piece)"
        :text="pieceMeta(piece)"
        textWrap="true"
        class="actions-meta"
      />
      <GridLayout
        v-for="item in items"
        :key="item.label"
        columns="34, *, auto, auto"
        class="actions-row"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="item.value ? `${item.label}, ${item.value}` : item.label"
        @tap="run(item)"
      >
        <Icon
          col="0"
          :name="item.icon"
          :size="18"
          :class="['actions-icon', { warn: item.warn }]"
        />
        <Label
          col="1"
          :text="item.label"
          :class="['actions-label', { warn: item.warn }]"
        />
        <Label v-if="item.value" col="2" :text="item.value" class="actions-value" />
        <Icon
          v-if="item.sub"
          col="3"
          name="chevron-right"
          :size="18"
          class="actions-icon"
        />
      </GridLayout>
    </StackLayout>
  </BottomSheet>
  <ChoiceSheet
    :open="!!choosing && !!sub()"
    :title="sub()?.label ?? ''"
    :subtitle="piece?.title"
    :items="sub()?.sub ?? []"
    :boxes="sub()?.checklist"
    @update:open="(on: boolean) => !on && (choosing = undefined)"
  />
</template>

<style>
.actions-title {
  margin-bottom: 4;
  font-family: Figtree-Bold;
  font-size: 16;
  color: var(--ink);
}
.actions-meta {
  margin-bottom: 8;
  font-size: 13;
  color: var(--ink-2);
}
.actions-row {
  height: 52;
  padding: 0 4;
}
.actions-icon {
  vertical-align: center;
  color: var(--ink-2);
}
.actions-label {
  vertical-align: center;
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink);
}
.actions-icon.warn,
.actions-label.warn {
  color: var(--warn);
}
.actions-value {
  margin-left: 8;
  vertical-align: center;
  font-size: 13;
  color: var(--ink-2);
}
</style>
