<script setup lang="ts">
// A drill answer button (DESIGN.md, Game Answer Buttons): card, hairline and
// Rest shadow; correct is the indigo fill, wrong the ember wash with an ember
// outline, revealed (the right answer after a miss) the wash with an indigo
// border, dim the others after answering, disabled while the next note loads.
// A small check or cross sits before the label. A button still marked from the
// last answer can be pressed again: the next note may have the same name.
import { computed } from 'nativescript-vue'
import { usePressed } from '../../lib/pressed'
import { Icon } from '../icon'

const props = withDefaults(
  defineProps<{
    label: string
    state?: 'default' | 'correct' | 'wrong' | 'revealed' | 'dim' | 'disabled'
  }>(),
  { state: 'default' },
)
const emit = defineEmits<{ press: [] }>()
const { pressed, onTouch } = usePressed()

const live = computed(() => props.state !== 'disabled')
const mark = computed(() =>
  props.state === 'wrong'
    ? 'x'
    : props.state === 'correct' || props.state === 'revealed'
      ? 'check'
      : undefined,
)
const spoken = {
  correct: ', correct',
  wrong: ', wrong',
  revealed: ', the right answer',
} as Record<string, string>
</script>

<template>
  <GridLayout
    :class="[
      'answer',
      `answer-${state}`,
      { 'answer-pressed': pressed && state === 'default' },
    ]"
    :isEnabled="live"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="label + (spoken[state] ?? '')"
    @tap="live && emit('press')"
    @touch="onTouch"
  >
    <StackLayout orientation="horizontal" class="answer-content">
      <Icon v-if="mark" :name="mark" :size="14" class="answer-mark" />
      <Label :text="label" class="answer-label" />
    </StackLayout>
  </GridLayout>
</template>

<style>
.answer {
  min-height: 56;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.answer-content {
  horizontal-align: center;
  vertical-align: center;
}
.answer-label {
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 24;
  color: var(--ink);
}
.answer-mark {
  margin-right: 4;
  vertical-align: center;
}
.answer-pressed {
  background-color: var(--thumb);
  border-color: var(--hair-strong);
  box-shadow: none;
}
.answer-correct {
  border-color: var(--accent);
  background-color: var(--accent);
}
.answer-correct .answer-label,
.answer-correct .answer-mark {
  color: var(--on-accent);
}
.answer-wrong {
  border-color: var(--warn-outline);
  background-color: var(--warn-soft);
  box-shadow: none;
}
.answer-wrong .answer-label,
.answer-wrong .answer-mark {
  color: var(--warn);
}
.answer-revealed {
  border-width: 1.5;
  border-color: var(--accent);
  background-color: var(--accent-soft);
  box-shadow: none;
}
.answer-revealed .answer-label,
.answer-revealed .answer-mark {
  color: var(--accent);
}
.answer-dim {
  background-color: var(--card-60);
  box-shadow: none;
}
.answer-dim .answer-label {
  color: var(--ink-2);
}
.answer-disabled {
  opacity: 0.4;
}
</style>
