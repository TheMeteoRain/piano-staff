<script setup lang="ts">
// The editor's side panel (DESIGN.md, Score editor › Side panel): a 300×500
// card at the trailing edge under the input bar's buttons, with the tabs as
// a Segmented control (or, with one tab, its name as the heading) and a
// close ×, then the open tab's content from the slot of its name. Portrait
// tablet makes it 332×600; on phone it is the content of a bottom sheet,
// without its own card.
import { computed } from 'vue'
import { SegmentedControl } from '@/shared/ui/segmented'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{
  tabs: { value: string; label: string }[]
  layout: 'desktop' | 'tablet' | 'phone'
}>()
const tab = defineModel<string>('tab', { required: true })
const emit = defineEmits<{ close: [] }>()
const heading = computed(() => props.tabs.find((t) => t.value === tab.value)?.label ?? '')
</script>

<template>
  <section
    :class="[
      'flex flex-col text-ink',
      layout === 'phone'
        ? 'h-[462px]'
        : 'max-w-[calc(100%-32px)] rounded-card border border-hair bg-card p-2 shadow-raised',
      layout === 'desktop' && 'h-[500px] w-[300px]',
      layout === 'tablet' && 'h-[600px] w-[332px]',
    ]"
    :aria-label="heading"
    data-testid="side-panel"
  >
    <header class="flex h-10 shrink-0 items-center gap-1.5">
      <h2 v-if="tabs.length === 1" class="ps-1.5 text-[16px] font-bold">
        {{ heading }}
      </h2>
      <SegmentedControl v-else v-model="tab" :items="tabs" :aria-label="heading" />
      <button
        type="button"
        aria-label="Close"
        title="Close · Esc"
        class="ms-auto grid size-9 place-items-center rounded-control text-ink pointer-coarse:size-11 pointer-fine:hover:bg-card-hover"
        @click="emit('close')"
      >
        <Icon name="x" :size="18" />
      </button>
    </header>
    <slot :name="tab" />
  </section>
</template>
