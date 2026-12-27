<script setup lang="ts">
// The button of one setting of how the sheet looks, as on web: its name and
// what is chosen, in the accent when that isn't the usual choice.
import { usePressed } from '@/shared/lib/pressed'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{
  label: string
  value: string
  changed: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ press: [] }>()
const { pressed, onTouch } = usePressed()
</script>

<template>
  <StackLayout
    orientation="horizontal"
    :class="[
      'look',
      { 'look-changed': changed, 'look-pressed': pressed, 'look-off': disabled },
    ]"
    :isEnabled="!disabled"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="`${label}: ${value}`"
    @tap="props.disabled || emit('press')"
    @touch="onTouch"
  >
    <Label :text="`${label} · ${value}`" class="look-text" />
    <Icon name="chevron-down" :size="15" class="look-icon" />
  </StackLayout>
</template>

<style>
.look {
  height: 44;
  margin: 0 8 8 0;
  padding: 0 12;
  border-radius: var(--rounded-control);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.look-pressed {
  background-color: var(--thumb);
}
.look-text {
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--ink);
  vertical-align: center;
}
.look-icon {
  margin-left: 6;
  color: var(--ink);
  vertical-align: center;
}
.look-changed {
  border-color: transparent;
  background-color: var(--accent-soft-solid);
}
.look-changed .look-text,
.look-changed .look-icon {
  color: var(--accent);
}
.look-off {
  opacity: 0.4;
}
</style>
