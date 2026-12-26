<script setup lang="ts">
// A number in a settings row (seconds, questions): a stepper from the rail
// width; on phone the value with a chevron, the whole row opening the browser's own
// picker (a native select laid over the row), as SettingChoice does.
import { computed } from 'vue'
import { Icon } from '@/shared/ui/icon'
import { Stepper } from '@/shared/ui/stepper'

const props = defineProps<{
  label: string
  min: number
  max: number
  step?: number
  /** after the value: "s" for seconds */
  unit?: string
  disabled?: boolean
}>()
const model = defineModel<number>({ required: true })
const step = computed(() => props.step ?? 1)
const values = computed(() =>
  Array.from(
    { length: Math.floor((props.max - props.min) / step.value) + 1 },
    (_, i) => props.min + i * step.value,
  ),
)
const shown = (n: number) => (props.unit ? `${n} ${props.unit}` : String(n))
</script>

<template>
  <Stepper
    v-model="model"
    :min="min"
    :max="max"
    :step="step"
    :unit="unit"
    :disabled="disabled"
    :aria-label="label"
    class="hidden! @rail/shell:inline-flex!"
  />
  <span
    class="flex items-center gap-1 text-body text-ink-2 @rail/shell:hidden"
    aria-hidden="true"
  >
    {{ shown(model) }}
    <Icon name="chevron-right" :size="16" />
  </span>
  <select
    v-model.number="model"
    :aria-label="label"
    :disabled="disabled"
    class="absolute inset-0 cursor-pointer appearance-none bg-transparent text-transparent focus-visible:-outline-offset-2 disabled:cursor-default @rail/shell:hidden [&>option]:bg-card [&>option]:text-ink"
  >
    <option v-for="n in values" :key="n" :value="n">{{ shown(n) }}</option>
  </select>
</template>
