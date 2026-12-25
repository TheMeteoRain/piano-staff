<script setup lang="ts">
// A piece as a list row, as on the web phone (DESIGN.md, Piece Card,
// phone): a 96×64 staff thumbnail, the title (with the collection mark at
// the end of its line when the piece is in a collection), composer,
// arranger and measure count, the key, time and tempo its score states,
// and where the learner is: "Learning" and, short, the last loop or when it
// was last practised, or "Not started" and the day it was added; a piece in
// Done shows the full ring with a check and "Done", one in Backlog the day
// it was added. Every line wraps; the text block keeps one height whichever
// lines a piece has, centred beside the thumbnail. The `menu` slot ends the
// row.
// While the learner chooses pieces (`selected` set) a checkbox sits on the
// thumbnail, the row toggles it, and the menu hides without giving up its
// place; a chosen row takes the accent wash with an accent outline, inset
// from the list's sides and the dividers. A `held` piece (already in the
// collection pieces are being added to) shows checked at 40%, without the
// wash, and can't be changed.
import { computed } from 'nativescript-vue'
import {
  addedLabel,
  collectionMark,
  factsLine,
  pieceMeta,
  rowFact,
  type Piece,
  type PracticeRecord,
} from '@piano-staff/core'
import { usePressed } from '@/shared/lib/pressed'
import { Checkbox } from '@/shared/ui/checkbox'
import { Icon } from '@/shared/ui/icon'
import { ProgressRing } from '@/shared/ui/progress-ring'
import PieceThumbnail from './PieceThumbnail.vue'

const props = withDefaults(
  defineProps<{
    piece: Piece
    record?: PracticeRecord
    selected?: boolean
    held?: boolean
    /** the names of the collections the piece is in, for its mark */
    collections?: string[]
  }>(),
  { selected: undefined, record: undefined, collections: () => [] },
)
const emit = defineEmits<{ open: [] }>()
const { pressed, onTouch } = usePressed()

const added = computed(() =>
  addedLabel(props.piece.createdAt).replace('Added', 'added'),
)
const meta = computed(() => pieceMeta(props.piece))
// the status line: its lead in ink, then the fact
const status = computed(() => {
  const { piece, record } = props
  if (piece.stage === 'done') return { lead: 'Done', fact: '' }
  if (piece.stage === 'backlog') return { lead: 'Backlog', fact: added.value }
  if (record) return { lead: 'Learning', fact: rowFact(record) }
  return { lead: 'Not started', fact: added.value }
})
const facts = computed(() => factsLine(props.piece.facts))
const label = computed(() =>
  [
    props.piece.title,
    props.collections.length && collectionMark(props.collections).label,
    meta.value,
    facts.value,
    [status.value.lead, status.value.fact].filter(Boolean).join(', '),
    props.held && 'already in the collection',
  ]
    .filter(Boolean)
    .join(', '),
)
const choosing = computed(() => props.selected !== undefined)
</script>

<template>
  <GridLayout columns="*, auto" class="piece-row">
    <StackLayout
      v-if="selected && !held"
      colSpan="2"
      class="piece-row-wash"
      isUserInteractionEnabled="false"
    />
    <GridLayout
      col="0"
      columns="96, *"
      :class="['piece-row-main', { 'piece-row-pressed': pressed && !choosing }]"
      accessible="true"
      :accessibilityRole="choosing ? 'checkbox' : 'button'"
      :accessibilityState="choosing ? (selected ? 'checked' : 'unchecked') : undefined"
      :accessibilityLabel="label"
      @tap="!held && emit('open')"
      @touch="onTouch"
    >
      <!-- keeps room for the title, two meta lines and the status line; a
           min-height on the row would leave its content at the top -->
      <StackLayout col="0" height="80" />
      <GridLayout col="0" verticalAlignment="center">
        <PieceThumbnail :piece="piece" :height="64" />
        <Checkbox
          v-if="choosing"
          :checked="!!selected"
          :class="['piece-row-box', { 'piece-row-held': held }]"
        />
      </GridLayout>
      <StackLayout col="1" class="piece-row-text">
        <GridLayout columns="*, auto">
          <Label col="0" :text="piece.title" textWrap="true" class="piece-row-title" />
          <StackLayout
            v-if="collections.length"
            col="1"
            orientation="horizontal"
            class="piece-row-mark"
            testID="collection-mark"
          >
            <Icon name="bookmark" :size="14" class="piece-row-mark-glyph" />
            <Label :text="String(collections.length)" class="piece-row-mark-count" />
          </StackLayout>
        </GridLayout>
        <Label v-if="meta" :text="meta" textWrap="true" class="piece-row-meta" />
        <Label v-if="facts" :text="facts" textWrap="true" class="piece-row-meta" />
        <GridLayout columns="auto, *" class="piece-row-status">
          <ProgressRing
            v-if="piece.stage === 'done'"
            col="0"
            :value="record?.progress ?? 0"
            :learned="piece.stage === 'done'"
            size="row"
            class="piece-row-ring"
          />
          <Label col="1" textWrap="true" class="piece-row-meta">
            <FormattedString>
              <Span :text="status.lead" class="piece-row-lead" />
              <Span v-if="status.fact" :text="` · ${status.fact}`" />
            </FormattedString>
          </Label>
        </GridLayout>
      </StackLayout>
    </GridLayout>
    <GridLayout
      v-if="$slots.menu"
      col="1"
      :visibility="choosing ? 'hidden' : 'visible'"
      verticalAlignment="center"
    >
      <slot name="menu" />
    </GridLayout>
  </GridLayout>
</template>

<style>
.piece-row-wash {
  margin: 4 -10;
  border-radius: 8;
  border-width: 1.5;
  border-color: var(--accent);
  background-color: var(--accent-soft);
}
.piece-row-main {
  padding: 12 0;
}
.piece-row-pressed {
  opacity: 0.6;
}
.piece-row-box {
  margin: 4;
  horizontal-align: left;
  vertical-align: top;
}
.piece-row-held {
  opacity: 0.4;
}
.piece-row-text {
  margin-left: 14;
  vertical-align: center;
}
.piece-row-title {
  font-family: Figtree-SemiBold;
  font-size: 16;
  letter-spacing: -0.01;
  color: var(--ink);
}
.piece-row-mark {
  margin: 2 0 0 8;
  vertical-align: top;
}
.piece-row-mark-glyph,
.piece-row-mark-count {
  vertical-align: center;
  color: var(--ink-2);
}
.piece-row-mark-count {
  margin-left: 4;
  font-family: Figtree-SemiBold;
  font-size: 13;
}
.piece-row-meta {
  font-size: 13;
  color: var(--ink-2);
  vertical-align: center;
}
.piece-row-lead {
  font-family: Figtree-SemiBold;
  color: var(--ink);
}
.piece-row-status {
  margin-top: 6;
}
.piece-row-ring {
  margin-right: 8;
  vertical-align: top;
}
</style>
