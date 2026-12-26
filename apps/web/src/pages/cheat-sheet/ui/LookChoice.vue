<script setup lang="ts" generic="T extends string">
// One setting of how the sheet looks and its choices, the usual one first. A
// menu, on a phone a bottom sheet.
import { computed, ref } from 'vue'
import { useOnPhone } from '@/shared/lib/on-phone'
import { ChoiceMenu, ChoiceSheet } from '@/shared/ui/choice'
import LookButton from './LookButton.vue'

const props = defineProps<{
  label: string
  options: { value: T; label: string }[]
  disabled?: boolean
}>()
const model = defineModel<T>({ required: true })

const onPhone = useOnPhone()
const open = ref(false)
const chosen = computed(
  () => props.options.find((o) => o.value === model.value)!.label,
)
const items = computed(() =>
  props.options.map((o) => ({
    label: o.label,
    checked: o.value === model.value,
    run: () => {
      model.value = o.value
    },
  })),
)
</script>

<template>
  <div>
    <component
      :is="onPhone ? 'div' : ChoiceMenu"
      v-bind="onPhone ? {} : { items, align: 'start' }"
    >
      <LookButton
        :label="label"
        :value="chosen"
        :changed="model !== options[0]!.value"
        :disabled="disabled"
        :aria-haspopup="onPhone ? 'dialog' : 'menu'"
        @click="open = onPhone"
      />
    </component>
    <ChoiceSheet
      v-if="onPhone"
      v-model:open="open"
      :title="label"
      :items="items"
    />
  </div>
</template>
