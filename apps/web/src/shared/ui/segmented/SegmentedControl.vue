<script setup lang="ts">
// A segmented control (view toggles, Page/Continuous, settings choices): a
// hairline card holding radio items; the selected item takes the indigo wash.
// With `iconsOnly` the labels become the items' accessible names and
// tooltips (`wide` items are 40px rather than 32px). An item can be disabled
// (40%) with a tooltip saying why. Items are 30px tall (38px on touch
// input); arrow keys move the selection. With `fill` the control spans its
// container in equal items, 40px tall overall (44px on touch).
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { Icon, type IconName } from '@/shared/ui/icon'

defineProps<{
  items: {
    value: string
    label: string
    icon?: IconName
    disabled?: boolean
    /** the tooltip, saying why an item is disabled */
    hint?: string
  }[]
  iconsOnly?: boolean
  wide?: boolean
  fill?: boolean
}>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <RadioGroupRoot
    v-model="model"
    orientation="horizontal"
    :class="fill ? 'flex' : 'inline-flex shrink-0'"
    class="gap-0.5 rounded-control border border-hair bg-card p-0.5 data-disabled:opacity-40"
  >
    <RadioGroupItem
      v-for="item in items"
      :key="item.value"
      :value="item.value"
      :disabled="item.disabled"
      :aria-label="iconsOnly ? item.label : undefined"
      :title="item.hint ?? (iconsOnly ? item.label : undefined)"
      :class="[
        'inline-flex items-center justify-center gap-1.5 rounded-sm text-control font-medium whitespace-nowrap text-ink transition-[color,background-color] duration-150 pointer-coarse:h-[38px]',
        fill ? 'h-[34px] flex-1' : 'h-[30px]',
        iconsOnly
          ? wide
            ? 'w-10 pointer-coarse:w-11'
            : 'w-8 pointer-coarse:w-11'
          : fill
            ? 'px-1'
            : 'px-3',
        'disabled:opacity-40',
        'data-[state=checked]:bg-accent-soft-solid data-[state=checked]:text-accent',
        'enabled:data-[state=unchecked]:pointer-fine:hover:bg-thumb enabled:data-[state=unchecked]:active:bg-thumb',
      ]"
    >
      <Icon v-if="item.icon" :name="item.icon" :size="16" />
      <span v-if="!iconsOnly">{{ item.label }}</span>
    </RadioGroupItem>
  </RadioGroupRoot>
</template>
