<script setup lang="ts">
// The open collection's actions, from the header's ⋯ (FEATURES.md ›
// Organising the Library › Phone), as on the web phone: its name and
// summary, then Rename, Add scores, Select (choosing among its pieces, off
// at 40% while it has none) and Delete collection, and a line saying its
// pieces stay.
import { collectionSummary, type Collection } from '@piano-staff/core'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon, type IconName } from '@/shared/ui/icon'

const props = defineProps<{
  collection: Collection
  count: number
  selectHint?: string
}>()
const emit = defineEmits<{ rename: []; add: []; select: []; delete: [] }>()
const open = defineModel<boolean>('open', { required: true })

type Action = 'rename' | 'add' | 'select' | 'delete'
const ACTIONS: { action: Action; icon: IconName; label: string }[] = [
  { action: 'rename', icon: 'pencil', label: 'Rename' },
  { action: 'add', icon: 'plus', label: 'Add scores' },
  { action: 'select', icon: 'list-checks', label: 'Select' },
  { action: 'delete', icon: 'trash-2', label: 'Delete collection' },
]
const off = (action: Action) => action === 'select' && !!props.selectHint
function act(action: Action) {
  if (off(action)) return
  open.value = false
  if (action === 'rename') emit('rename')
  else if (action === 'add') emit('add')
  else if (action === 'select') emit('select')
  else emit('delete')
}
</script>

<template>
  <BottomSheet v-model:open="open">
    <StackLayout>
      <Label :text="collection.name" textWrap="true" class="actions-title" />
      <Label :text="collectionSummary(count)" class="actions-meta" />
      <GridLayout
        v-for="a in ACTIONS"
        :key="a.action"
        columns="34, *"
        :class="['actions-row', { 'actions-off': off(a.action) }]"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="off(a.action) ? `${a.label}, ${selectHint}` : a.label"
        :accessibilityState="off(a.action) ? 'disabled' : undefined"
        @tap="act(a.action)"
      >
        <Icon
          col="0"
          :name="a.icon"
          :size="18"
          :class="['actions-icon', { warn: a.action === 'delete' }]"
        />
        <Label
          col="1"
          :text="a.label"
          :class="['actions-label', { warn: a.action === 'delete' }]"
        />
      </GridLayout>
      <Label
        text="Deleting a collection doesn’t delete its scores."
        textWrap="true"
        class="collection-sheet-note"
      />
    </StackLayout>
  </BottomSheet>
</template>

<style>
.actions-off {
  opacity: 0.4;
}
.collection-sheet-note {
  margin-top: 8;
  font-size: 13;
  color: var(--ink-2);
}
</style>
