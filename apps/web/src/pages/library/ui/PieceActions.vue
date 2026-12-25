<script setup lang="ts">
// A piece's actions on phone (DESIGN.md, Export › Phone; Penpot
// `Phone / Library · piece actions`): a bottom sheet from the row's ⋯ with
// the title and its meta line, then 52px rows; Delete in ember. A row with
// choices (Move to, Add to collection) shows its value (one line, cut short
// with an ellipsis) and a chevron and opens its own sheet of them.
import { ref } from 'vue'
import { pieceMeta, type Piece, type PracticeRecord } from '@piano-staff/core'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { ChoiceSheet } from '@/shared/ui/choice'
import { Icon } from '@/shared/ui/icon'
import type { MenuItem } from '@/shared/ui/more-menu'

const props = defineProps<{
  piece?: Piece
  record?: PracticeRecord
  items: MenuItem[]
}>()
const open = defineModel<boolean>('open', { required: true })
/** the label of the row whose choices are open */
const choosing = ref<string>()

function run(item: MenuItem) {
  open.value = false
  if (item.sub) choosing.value = item.label
  else item.run?.()
}
const sub = () => props.items.find((i) => i.label === choosing.value)
</script>

<template>
  <BottomSheet
    v-model:open="open"
    :title="piece?.title"
    title-class="mb-1 text-title font-bold"
  >
    <p v-if="piece" class="mb-2 text-meta text-ink-2">
      {{ pieceMeta(piece) }}
    </p>
    <ul aria-label="Piece actions">
      <li v-for="item in items" :key="item.label">
        <button
          type="button"
          :disabled="item.disabled"
          :class="[
            'flex h-[52px] w-full items-center gap-4 rounded-control px-1 text-body font-medium active:bg-accent-soft disabled:opacity-40',
            item.warn ? 'text-warn' : 'text-ink',
          ]"
          @click="run(item)"
        >
          <Icon
            :name="item.icon"
            :size="18"
            :class="item.warn ? 'text-warn' : 'text-ink-2'"
          />
          <span class="shrink-0 text-left">{{ item.label }}</span>
          <span v-if="item.value" class="ms-auto min-w-0 truncate text-meta text-ink-2">{{
            item.value
          }}</span>
          <Icon
            v-if="item.sub"
            name="chevron-right"
            :size="18"
            class="shrink-0 text-ink-2"
          />
        </button>
      </li>
    </ul>
  </BottomSheet>
  <ChoiceSheet
    :open="!!choosing && !!sub()"
    :title="sub()?.label ?? ''"
    :subtitle="piece?.title"
    :items="sub()?.sub ?? []"
    :boxes="sub()?.checklist"
    @update:open="(on) => !on && (choosing = undefined)"
  />
</template>
