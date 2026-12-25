<script setup lang="ts">
// Choices in a phone bottom sheet (FEATURES.md › Organising the Library ›
// Phone): the title and an optional line under it, then 52px rows. With
// `boxes` each row leads with a 22px checkbox (on, off, or mixed with a
// dash: a checklist, each tap applied at once); otherwise the chosen row
// ends with a check and a tap closes the sheet.
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'
import type { Choice } from './types'

defineProps<{
  title: string
  subtitle?: string
  items: Choice[]
  boxes?: boolean
}>()
const open = defineModel<boolean>('open', { required: true })

function run(item: Choice) {
  if (!item.keepOpen) open.value = false
  item.run()
}
</script>

<template>
  <BottomSheet
    v-model:open="open"
    :title="title"
    :title-class="subtitle ? 'mb-1 text-title font-bold' : 'mb-2 text-title font-bold'"
  >
    <p v-if="subtitle" class="mb-2 text-meta text-ink-2">{{ subtitle }}</p>
    <ul :aria-label="title">
      <li
        v-for="item in items"
        :key="item.label"
        :class="item.group && 'mt-1 border-t border-hair pt-1'"
      >
        <button
          type="button"
          :role="item.checked === undefined ? undefined : boxes ? 'checkbox' : 'menuitemradio'"
          :aria-checked="item.checked"
          class="flex min-h-[52px] w-full items-center gap-4 rounded-control px-1 text-left text-body font-medium text-ink active:bg-accent-soft"
          @click="run(item)"
        >
          <span
            v-if="boxes && item.checked !== undefined"
            aria-hidden="true"
            :class="[
              'grid size-[22px] shrink-0 place-items-center rounded-sm',
              item.checked
                ? 'bg-accent text-on-accent'
                : 'border-[1.5px] border-hair-strong bg-card',
            ]"
          >
            <Icon
              v-if="item.checked"
              :name="item.checked === 'mixed' ? 'minus' : 'check'"
              :size="16"
            />
          </span>
          <Icon
            v-else-if="item.icon"
            :name="item.icon"
            :size="18"
            class="shrink-0 text-ink-2"
          />
          <span class="flex min-w-0 flex-1 flex-col">
            {{ item.label }}
            <span v-if="item.hint" class="text-meta font-normal text-ink-2">{{
              item.hint
            }}</span>
          </span>
          <Icon
            v-if="!boxes && item.checked === true"
            name="check"
            :size="18"
            class="shrink-0 text-accent"
          />
        </button>
      </li>
    </ul>
  </BottomSheet>
</template>
