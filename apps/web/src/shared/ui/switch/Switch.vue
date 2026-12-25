<script setup lang="ts">
// A switch: 46×26 (36×22 compact, in tool popovers), track off, indigo on,
// card-coloured knob (near-white ink when on in the dark theme); 44px to a
// touch either way. Give it an accessible name (aria-label, or a <label>).
import { SwitchRoot, SwitchThumb } from 'reka-ui'

defineProps<{ disabled?: boolean; compact?: boolean }>()
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <SwitchRoot
    v-model="model"
    :disabled="disabled"
    :class="[
      'inline-flex shrink-0 items-center rounded-full bg-track p-[3px] transition-colors duration-150 data-[state=checked]:bg-accent disabled:opacity-40',
      // on touch either size reaches 44px each way
      compact
        ? 'relative h-[22px] w-9 pointer-coarse:after:absolute pointer-coarse:after:inset-[-11px_-4px]'
        : 'relative h-[26px] w-[46px] pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-[9px]',
    ]"
  >
    <SwitchThumb
      :class="[
        'pointer-events-none block rounded-full bg-card shadow-knob transition-transform dark:data-[state=checked]:bg-ink duration-150 ease-out',
        compact
          ? 'size-4 data-[state=checked]:translate-x-[14px]'
          : 'size-5 data-[state=checked]:translate-x-5',
      ]"
    />
  </SwitchRoot>
</template>
