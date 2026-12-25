<script setup lang="ts">
// The end of a deck, calm, as on the web: "Deck done", how many cards were
// known at first sight and how many came back, the cards marked Not yet as
// small tiles with their answers (two a row). No percentage, no clock. Its
// buttons (Go through these again, Done) sit at the bottom of the page.
import { computed } from 'nativescript-vue'
import {
  KEY_SIGNATURES,
  clefOf,
  flashCardMei,
  staffPlace,
  type DrillId,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'

const props = defineProps<{
  drill: DrillId
  knew: number
  of: number
  notYet: string[]
  /** "3 came back a second time." */
  cameBack?: string
}>()

const answer = (item: string): [string, string] => {
  const key = KEY_SIGNATURES.find((k) => k.key.id === item)
  if (key) return [key.major, key.minor]
  const place = staffPlace(item, clefOf(props.drill, item))
  return [item, place.charAt(0).toUpperCase() + place.slice(1)]
}
const summary = computed(
  () =>
    `You knew ${props.knew} of ${props.of} at first sight.${props.cameBack ? ` ${props.cameBack}` : ''}`,
)
const rows = computed(() =>
  Array.from({ length: Math.ceil(props.notYet.length / 2) }, (_, r) =>
    props.notYet.slice(r * 2, r * 2 + 2),
  ),
)
</script>

<template>
  <StackLayout class="deck-end">
    <Label text="Deck done" class="deck-end-title" />
    <Label :text="summary" textWrap="true" class="deck-end-line" />
    <template v-if="notYet.length">
      <Label text="To go through again" class="deck-end-heading" />
      <GridLayout
        v-for="(row, r) in rows"
        :key="r"
        columns="*, 12, *"
        class="deck-end-row"
      >
        <StackLayout v-for="(item, i) in row" :key="item" :col="i * 2">
          <StaffThumbnail
            class="paper deck-end-tile"
            accessibilityHidden="true"
          >
            <DrillStaff
              crop
              :mei="flashCardMei(drill, item)"
              class="deck-end-staff"
            />
          </StaffThumbnail>
          <Label :text="answer(item)[0]" class="deck-end-answer" />
          <Label :text="answer(item)[1]" class="deck-end-place" />
        </StackLayout>
      </GridLayout>
    </template>
  </StackLayout>
</template>

<style>
.deck-end {
  padding: 20;
  border-radius: var(--rounded-card);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.deck-end-title {
  font-family: Figtree-Bold;
  font-size: 26;
  letter-spacing: -0.02;
  color: var(--ink);
}
.deck-end-line {
  margin-top: 8;
  font-size: 15;
  color: var(--ink-2);
}
.deck-end-heading {
  margin-top: 20;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.deck-end-row {
  margin-top: 10;
}
.deck-end-tile {
  height: 60;
}
.deck-end-staff {
  margin: 4 8;
}
.deck-end-answer {
  margin-top: 8;
  font-family: Figtree-Bold;
  font-size: 13;
  color: var(--ink);
}
.deck-end-place {
  font-size: 12;
  color: var(--ink-2);
}
</style>
