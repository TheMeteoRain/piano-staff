<script setup lang="ts">
// A choice in a settings row: a segmented control from the rail width (44px
// items on touch); on
// phone the chosen value with a chevron, the whole row opening the
// browser's own picker (a native select laid over the row).
import { computed } from 'vue'
import { Icon } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'

const props = defineProps<{
  label: string
  items: { value: string; label: string }[]
}>()
const model = defineModel<string>({ required: true })
const chosen = computed(
  () => props.items.find((i) => i.value === model.value)?.label,
)
</script>

<template>
  <SegmentedControl
    v-model="model"
    :items="items"
    :aria-label="label"
    class="hidden! @rail/shell:inline-flex! pointer-coarse:*:h-11!"
  />
  <span
    class="flex items-center gap-1 text-body text-ink-2 @rail/shell:hidden"
    aria-hidden="true"
  >
    {{ chosen }}
    <Icon name="chevron-right" :size="16" />
  </span>
  <select
    v-model="model"
    :aria-label="label"
    class="absolute inset-0 cursor-pointer appearance-none bg-transparent text-transparent focus-visible:-outline-offset-2 @rail/shell:hidden [&>option]:bg-card [&>option]:text-ink"
  >
    <option v-for="item in items" :key="item.value" :value="item.value">
      {{ item.label }}
    </option>
  </select>
</template>
