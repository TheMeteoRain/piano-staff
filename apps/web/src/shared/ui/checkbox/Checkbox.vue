<script setup lang="ts">
// A 20px checkbox (DESIGN.md, Export): 6px corners; on, the accent fill with
// a white check; off, the card fill with a 1.5px hair-strong border.
// `decorative` draws the box only, for a control that is a checkbox as a
// whole (a piece card while choosing pieces).
import { CheckboxIndicator, CheckboxRoot } from 'reka-ui'
import { Icon } from '@/shared/ui/icon'

defineProps<{ decorative?: boolean }>()
const checked = defineModel<boolean>({ default: false })
</script>

<template>
  <span
    v-if="decorative"
    aria-hidden="true"
    :class="[
      'grid size-5 shrink-0 place-items-center rounded-sm',
      checked
        ? 'bg-accent text-on-accent'
        : 'border-[1.5px] border-hair-strong bg-card',
    ]"
  >
    <Icon v-if="checked" name="check" :size="16" />
  </span>
  <CheckboxRoot
    v-else
    v-model="checked"
    class="grid size-5 shrink-0 place-items-center rounded-sm border-[1.5px] border-hair-strong bg-card text-on-accent data-[state=checked]:border-accent data-[state=checked]:bg-accent"
  >
    <CheckboxIndicator>
      <Icon name="check" :size="16" />
    </CheckboxIndicator>
  </CheckboxRoot>
</template>
