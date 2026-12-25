<script setup lang="ts">
// Buttons (DESIGN.md, Buttons): primary, warn (confirms what can't be
// undone) and ghost carry a label and an optional leading icon; icon kinds carry only an icon and use `label` as
// their accessible name. The play button is 52×48 at sm/md/touch and the
// 64pt round phone play button at lg.
import { computed } from 'nativescript-vue'
import { usePressed } from '../../lib/pressed'
import { Icon, type IconName } from '../icon'

const props = withDefaults(
  defineProps<{
    kind?: 'primary' | 'warn' | 'ghost' | 'icon' | 'icon-plain' | 'play'
    size?: 'sm' | 'md' | 'touch' | 'lg'
    icon?: IconName
    label?: string
    loading?: boolean
    disabled?: boolean
    playing?: boolean
  }>(),
  { kind: 'primary', size: 'touch' },
)
const emit = defineEmits<{ press: [] }>()
const { pressed, onTouch } = usePressed()

const iconOnly = computed(
  () => !['primary', 'warn', 'ghost'].includes(props.kind),
)
const glyph = computed<IconName | undefined>(() =>
  props.loading
    ? 'loader-circle'
    : props.kind === 'play'
      ? props.playing
        ? 'pause'
        : 'play'
      : props.icon,
)
const round = computed(() => props.kind === 'play' && props.size === 'lg')
const iconSize = computed(() => (round.value ? 24 : iconOnly.value ? 18 : 16))

function tap() {
  if (!props.disabled && !props.loading) emit('press')
}
</script>

<template>
  <GridLayout
    :class="[
      'btn',
      `btn-${kind}`,
      `btn-${size}`,
      { 'btn-round': round, 'btn-pressed': pressed, 'btn-disabled': disabled },
    ]"
    :isEnabled="!disabled"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="label"
    @tap="tap"
    @touch="onTouch"
  >
    <StackLayout orientation="horizontal" class="btn-content">
      <Icon
        v-if="glyph"
        :name="glyph"
        :size="iconSize"
        :class="[
          'btn-glyph',
          { 'btn-spin': loading, 'btn-glyph-gap': !iconOnly && label },
        ]"
      />
      <Label v-if="!iconOnly && label" :text="label" class="btn-label" />
    </StackLayout>
  </GridLayout>
</template>

<style>
.btn {
  border-radius: 8;
  padding: 0 16;
}
.btn-content {
  horizontal-align: center;
  vertical-align: center;
}
.btn-glyph,
.btn-label {
  vertical-align: center;
}
.btn-glyph-gap {
  margin-right: 8;
}
.btn-label {
  font-family: Figtree-SemiBold;
  font-size: 14;
}
.btn-sm {
  height: 36;
}
.btn-md {
  height: 40;
}
.btn-touch {
  height: 44;
}
.btn-lg {
  height: 48;
}

.btn-primary,
.btn-play {
  background-color: var(--accent);
}
.btn-primary .btn-glyph,
.btn-primary .btn-label,
.btn-play .btn-glyph {
  color: var(--on-accent);
}
.btn-primary.btn-pressed,
.btn-play.btn-pressed {
  background-color: var(--accent-pressed);
}

.btn-warn {
  background-color: var(--warn);
}
.btn-warn .btn-glyph,
.btn-warn .btn-label {
  color: var(--on-accent);
}
.btn-warn.btn-pressed {
  opacity: 0.85;
}

.btn-ghost,
.btn-icon {
  background-color: var(--card);
  border-width: 1;
  border-color: var(--hair);
}
.btn-ghost .btn-glyph,
.btn-ghost .btn-label,
.btn-icon .btn-glyph,
.btn-icon-plain .btn-glyph {
  color: var(--ink);
}
.btn-ghost.btn-pressed,
.btn-icon.btn-pressed {
  background-color: var(--thumb);
  border-color: var(--hair-strong);
}

.btn-icon,
.btn-icon-plain {
  padding: 0;
}
.btn-icon-plain.btn-pressed {
  background-color: var(--accent-soft);
}
.btn-icon-plain.btn-pressed .btn-glyph {
  color: var(--accent);
}
.btn-icon.btn-sm,
.btn-icon-plain.btn-sm {
  width: 36;
}
.btn-icon.btn-md,
.btn-icon-plain.btn-md {
  width: 40;
}
.btn-icon.btn-touch,
.btn-icon-plain.btn-touch {
  width: 44;
}
.btn-icon.btn-lg,
.btn-icon-plain.btn-lg {
  width: 48;
}

.btn-play {
  width: 52;
  height: 48;
  padding: 0;
}
.btn-play.btn-round {
  width: 64;
  height: 64;
  border-radius: 32;
}

.btn-disabled {
  opacity: 0.4;
}
.btn-spin {
  animation-name: btn-spin;
  animation-duration: 0.9s;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}
@keyframes btn-spin {
  from {
    transform: rotate(0);
  }
  to {
    transform: rotate(360);
  }
}
</style>
