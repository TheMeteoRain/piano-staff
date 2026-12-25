<script setup lang="ts">
// A number stepper: − value + in one hairline group, 36px tall (44px on touch
// input), with an optional unit after the value ("3 s"). − is disabled at
// `min` and + at `max`; values stay within them. `disabled` stops both
// buttons without fading them: the settings row around it fades instead.
import { Icon } from '@/shared/ui/icon'

const props = withDefaults(
  defineProps<{
    min: number
    max: number
    step?: number
    format?: (n: number) => string
    unit?: string
    disabled?: boolean
  }>(),
  { step: 1, format: (n: number) => String(n), unit: undefined },
)
const model = defineModel<number>({ required: true })

function change(direction: 1 | -1) {
  model.value = Math.min(
    props.max,
    Math.max(props.min, model.value + direction * props.step),
  )
}
</script>

<template>
  <div
    role="group"
    class="inline-flex h-9 shrink-0 items-stretch rounded-control border border-hair-strong bg-card text-ink pointer-coarse:h-11"
  >
    <button
      type="button"
      aria-label="Decrease"
      :disabled="disabled || model <= min"
      :class="[
        'grid w-[34px] place-items-center rounded-l-[7px] enabled:pointer-fine:hover:bg-card-hover enabled:active:bg-thumb pointer-coarse:w-11',
        !disabled && 'disabled:opacity-40',
      ]"
      @click="change(-1)"
    >
      <Icon name="minus" :size="18" />
    </button>
    <output
      aria-live="polite"
      class="flex min-w-[50px] items-center justify-center gap-0.5 border-x border-hair px-2 text-control font-semibold tabular-nums"
      >{{ format(model)
      }}<span v-if="unit" class="text-label font-normal text-ink-2">{{
        unit
      }}</span></output
    >
    <button
      type="button"
      aria-label="Increase"
      :disabled="disabled || model >= max"
      :class="[
        'grid w-[34px] place-items-center rounded-r-[7px] enabled:pointer-fine:hover:bg-card-hover enabled:active:bg-thumb pointer-coarse:w-11',
        !disabled && 'disabled:opacity-40',
      ]"
      @click="change(1)"
    >
      <Icon name="plus" :size="18" />
    </button>
  </div>
</template>
