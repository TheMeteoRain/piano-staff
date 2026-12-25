<script setup lang="ts">
// A switch (DESIGN.md, Inputs): 46×26 pill (compact 36×22), track off,
// indigo on, a card knob with the Knob shadow (near-white ink when on in the
// dark theme). The tap target is 44pt tall.
// Give it an accessible name with `accessibilityLabel`.
defineProps<{ modelValue: boolean; disabled?: boolean; compact?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>

<template>
  <GridLayout
    :class="[
      'switch',
      {
        'switch-on': modelValue,
        'switch-compact': compact,
        'switch-disabled': disabled,
      },
    ]"
    :isEnabled="!disabled"
    accessible="true"
    accessibilityRole="switch"
    :accessibilityState="modelValue ? 'checked' : 'unchecked'"
    @tap="emit('update:modelValue', !modelValue)"
  >
    <GridLayout class="switch-track">
      <StackLayout class="switch-knob" />
    </GridLayout>
  </GridLayout>
</template>

<style>
.switch {
  height: 44;
  horizontal-align: left;
}
.switch-track {
  width: 46;
  height: 26;
  border-radius: 13;
  background-color: var(--track);
  vertical-align: center;
}
.switch-knob {
  width: 22;
  height: 22;
  margin: 0 2;
  border-radius: 11;
  background-color: var(--card);
  box-shadow: var(--elevation-knob);
  horizontal-align: left;
  vertical-align: center;
}
.switch-on .switch-track {
  background-color: var(--accent);
}
.switch-on .switch-knob {
  horizontal-align: right;
}
/* near-white so it reads on the light indigo track */
.ns-dark .switch-on .switch-knob {
  background-color: var(--ink);
}
.switch-compact .switch-track {
  width: 36;
  height: 22;
  border-radius: 11;
}
.switch-compact .switch-knob {
  width: 18;
  height: 18;
  border-radius: 9;
}
.switch-disabled {
  opacity: 0.4;
}
</style>
