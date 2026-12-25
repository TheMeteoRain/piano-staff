<script setup lang="ts">
// Every button in the app (DESIGN.md, Buttons and Component states).
// primary/warn/ghost show `label` as text (warn confirms what can't be undone); the icon kinds and play use it as the
// accessible name. Sizes are 36/40/44/48 tall; play is 52×48, and the 64px
// round phone play button at `lg`. Hover cues exist on fine pointers only.
// The slot follows the label (a key hint). A `data-pressed` attribute
// shows the Pressed state without a pointer (a keyboard shortcut).
import { computed } from 'vue'
import { cn } from '@/shared/lib/utils'
import { useWaitShown } from '@/shared/lib/wait-shown'
import { Icon, type IconName } from '@/shared/ui/icon'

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
  { kind: 'primary', size: 'md' },
)
const emit = defineEmits<{ press: [] }>()

const HEIGHT = { sm: 'h-9', md: 'h-10', touch: 'h-11', lg: 'h-12' }
const SQUARE = { sm: 'size-9', md: 'size-10', touch: 'size-11', lg: 'size-12' }

// the spinner keeps the Waiting timing; the press is ignored all the while
const spinning = useWaitShown(() => !!props.loading)

const hasText = computed(
  () => ['primary', 'warn', 'ghost'].includes(props.kind),
)
const shownIcon = computed<IconName | undefined>(() => {
  if (spinning.value) return 'loader-circle'
  if (props.kind === 'play') return props.playing ? 'pause' : 'play'
  return props.icon
})
// filled play/pause glyphs read larger than stroked icons, so they are drawn smaller
const iconSize = computed(() => {
  if (hasText.value) return shownIcon.value === 'play' ? 12 : 16
  if (props.kind === 'play') return props.size === 'lg' ? 20 : 16
  return props.size === 'touch' || props.size === 'lg' ? 18 : 16
})

const classes = computed(() =>
  cn(
    'inline-flex shrink-0 select-none items-center justify-center rounded-control text-control font-semibold transition-[color,background-color,border-color,scale] duration-150 disabled:opacity-40',
    hasText.value && ['gap-2 px-4', HEIGHT[props.size]],
    (props.kind === 'icon' || props.kind === 'icon-plain') &&
      SQUARE[props.size],
    props.kind === 'play' &&
      (props.size === 'lg' ? 'size-16 rounded-full' : 'h-12 w-[52px]'),
    (props.kind === 'primary' || props.kind === 'play') &&
      'bg-accent text-on-accent enabled:pointer-fine:hover:bg-accent-hover enabled:active:bg-accent-pressed enabled:pointer-fine:active:bg-accent-pressed data-pressed:bg-accent-pressed',
    props.kind === 'warn' &&
      'bg-warn text-on-accent enabled:pointer-fine:hover:brightness-110 enabled:active:brightness-90 enabled:pointer-fine:active:brightness-90 transition-[filter,scale]',
    (props.kind === 'ghost' || props.kind === 'icon') &&
      'border border-hair bg-card text-ink enabled:pointer-fine:hover:border-hair-strong enabled:pointer-fine:hover:bg-card-hover enabled:active:border-hair-strong enabled:active:bg-thumb enabled:pointer-fine:active:bg-thumb data-pressed:border-hair-strong data-pressed:bg-thumb',
    props.kind === 'icon-plain' &&
      'text-ink enabled:pointer-fine:hover:bg-accent-soft enabled:active:bg-accent-soft enabled:active:text-accent enabled:pointer-fine:active:text-accent data-pressed:bg-accent-soft data-pressed:text-accent',
    props.loading && 'cursor-progress',
  ),
)

function onClick() {
  if (!props.loading) emit('press')
}
</script>

<template>
  <button
    type="button"
    :class="classes"
    :disabled="disabled"
    :aria-label="hasText ? undefined : label"
    :aria-busy="loading || undefined"
    @click="onClick"
  >
    <Icon
      v-if="shownIcon"
      :name="shownIcon"
      :size="iconSize"
      :fill="
        shownIcon === 'play' || shownIcon === 'pause' ? 'currentColor' : 'none'
      "
      :class="spinning && 'animate-spin'"
    />
    <span v-if="hasText">{{ label }}</span>
    <slot />
  </button>
</template>
