<script setup lang="ts">
// One deck card, as on the web phone: the paper frame (taking the height the
// text leaves), the score line, the name, its line, how it works and the
// round, then pinned to the bottom a drill's line on what a tap does, or a
// cheat sheet's Open. The deck sizes the card and handles its taps.
import {
  chordMei,
  drillCardMei,
  percent,
  playedLabel,
  tapHint,
  type DeckItem,
  type DrillResult,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { Button } from '@/shared/ui/button'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import CircleTile from './CircleTile.vue'

const props = defineProps<{
  item: DeckItem
  result?: DrillResult
  how: string
  round?: string
}>()
const emit = defineEmits<{ open: [] }>()
const { paperClass } = useNotationPaper()

// the Theory card's chord in the frame's middle; a drill's 7-note staff
const mei = props.item.drill
  ? props.item.drill.kind === 'chords'
    ? chordMei('C:major', { centred: true })
    : drillCardMei(props.item.drill.id)
  : props.item.sheet?.tile
const lit = Object.fromEntries(
  (props.item.sheet?.tileKeys ?? []).map((k) => [k, 'lit-right' as const]),
)
</script>

<template>
  <GridLayout rows="*, auto, auto" class="deck-card">
    <StaffThumbnail row="0" :class="paperClass" accessibilityHidden="true">
      <DrillStaff
        v-if="mei"
        crop
        :mei="mei"
        :class="item.drill?.kind === 'chords' ? 'deck-chord' : 'deck-staff'"
      />
      <PianoKeyboard
        v-else-if="item.sheet?.tileKeys"
        from="C4"
        to="B4"
        readonly
        :labels="false"
        :keys="lit"
        class="deck-keys"
      />
      <CircleTile v-else class="deck-circle" />
    </StaffThumbnail>
    <StackLayout row="1" class="deck-text">
      <Label v-if="result" class="deck-score">
        <FormattedString>
          <Span
            :text="`${percent(result)}%`"
            :class="percent(result) < 80 ? 'deck-weak' : 'deck-strong'"
          />
          <Span :text="` last time · ${playedLabel(result.finishedAt)}`" />
        </FormattedString>
      </Label>
      <Label :text="item.name" textWrap="true" class="deck-name" />
      <Label :text="item.line" textWrap="true" class="deck-line" />
      <Label :text="how" textWrap="true" class="deck-how" />
      <Label v-if="round" :text="round" textWrap="true" class="deck-round" />
    </StackLayout>
    <Label
      v-if="item.drill"
      row="2"
      :text="tapHint(item.drill.id)"
      class="deck-hint"
    />
    <Button
      v-else
      row="2"
      kind="primary"
      size="lg"
      icon="book-open"
      label="Open"
      :accessibilityLabel="`Open ${item.name}`"
      class="deck-open"
      @press="emit('open')"
    />
  </GridLayout>
</template>

<style>
.deck-card {
  padding: 16;
  border-radius: var(--rounded-card);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.deck-staff {
  margin: 4 10;
}
.deck-chord {
  margin: 12 10;
}
.deck-keys {
  width: 260;
  height: 110;
  horizontal-align: center;
  vertical-align: center;
}
.deck-circle {
  margin: 8;
}
.deck-text {
  margin-top: 14;
}
.deck-score {
  margin-bottom: 4;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.deck-strong {
  color: var(--ink);
}
.deck-weak {
  color: var(--warn);
}
.deck-name {
  font-family: Figtree-Bold;
  font-size: 24;
  letter-spacing: -0.02;
  color: var(--ink);
}
.deck-line {
  margin-top: 4;
  font-size: 16;
  color: var(--ink-2);
}
.deck-how {
  margin-top: 8;
  font-size: 14;
  line-height: 4;
  color: var(--ink);
}
.deck-round {
  margin-top: 6;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.deck-hint {
  margin-top: 16;
  font-family: Figtree-Medium;
  font-size: 13;
  color: var(--ink-2);
}
.deck-open {
  margin-top: 16;
}
</style>
