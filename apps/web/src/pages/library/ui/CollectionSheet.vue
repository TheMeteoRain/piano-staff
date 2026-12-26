<script setup lang="ts">
// The phone's actions for the open collection, from the header's ⋯
// (FEATURES.md › Organising the Library › Phone): its name and summary,
// then Rename, Add scores, Select (choosing among its pieces, off while it
// has none, `selectHint` saying why) and Delete collection, and a line
// saying its pieces stay.
import { collectionSummary, type Collection } from '@piano-staff/core'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon, type IconName } from '@/shared/ui/icon'

defineProps<{ collection: Collection; count: number; selectHint?: string }>()
const emit = defineEmits<{ rename: []; add: []; select: []; delete: [] }>()
const open = defineModel<boolean>('open', { required: true })

type Action = 'rename' | 'add' | 'select' | 'delete'
function act(action: Action) {
  open.value = false
  if (action === 'rename') emit('rename')
  else if (action === 'add') emit('add')
  else if (action === 'select') emit('select')
  else emit('delete')
}
const ACTIONS: { action: Action; icon: IconName; label: string }[] = [
  { action: 'rename', icon: 'pencil', label: 'Rename' },
  { action: 'add', icon: 'plus', label: 'Add scores' },
  { action: 'select', icon: 'list-checks', label: 'Select' },
  { action: 'delete', icon: 'trash-2', label: 'Delete collection' },
]
</script>

<template>
  <BottomSheet
    v-model:open="open"
    :title="collection.name"
    title-class="mb-1 text-title font-bold"
  >
    <p class="mb-2 text-meta text-ink-2">{{ collectionSummary(count) }}</p>
    <ul aria-label="Collection actions">
      <li v-for="a in ACTIONS" :key="a.action">
        <button
          type="button"
          :disabled="a.action === 'select' && !!selectHint"
          :title="a.action === 'select' ? selectHint : undefined"
          :class="[
            'flex h-[52px] w-full items-center gap-4 rounded-control px-1 text-body font-medium active:bg-accent-soft disabled:opacity-40 disabled:active:bg-transparent',
            a.action === 'delete' ? 'text-warn' : 'text-ink',
          ]"
          @click="act(a.action)"
        >
          <Icon
            :name="a.icon"
            :size="18"
            :class="a.action === 'delete' ? 'text-warn' : 'text-ink-2'"
          />
          {{ a.label }}
        </button>
      </li>
    </ul>
    <p class="mt-2 text-meta text-ink-2">Deleting a collection doesn’t delete its scores.</p>
  </BottomSheet>
</template>
