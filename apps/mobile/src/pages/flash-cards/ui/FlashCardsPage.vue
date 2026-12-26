<script setup lang="ts">
// A topic's flash cards, full screen over the tabs, as on the web phone
// (FEATURES.md › Flash cards): the game bar ("Treble clef · Flash cards",
// "Card 4 of 15", one progress segment per card, no timer; the title
// switches topic or mode), then one large card, with the answer buttons
// fixed at the bottom of the screen. Show answer or a tap turns it; Not yet and Knew it mark it and the
// next card slides in. A Not yet card comes back once at the end; its
// segment takes the ember. The finished deck is stored as played (never as
// the topic's score) and the end card offers the Not yet cards again.
import { computed, ref, shallowRef } from 'nativescript-vue'
import {
  cameBackLine,
  deckDone,
  deckResult,
  drill as findDrill,
  isLandmark,
  knewCount,
  markCard,
  newDeck,
  notYetCards,
  seededRandom,
  type Drill,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { launchNumber } from '@/shared/lib/launch-arguments'
import { fullScreen, goBack, taskIn } from '@/shared/lib/navigation'
import { Button } from '@/shared/ui/button'
import { GameBar } from '@/widgets/game-bar'
import { TopicSwitcher } from '@/widgets/topic-switcher'
import DeckEnd from './DeckEnd.vue'
import FlashCard from './FlashCard.vue'

const props = defineProps<{ drill: string }>()
function onShown() {
  fullScreen.value = true
  taskIn.value = 'exercises'
}
const { drillResults, preferences } = useAdapters()
const drill = findDrill(props.drill) as Drill
const keys = drill.kind === 'keys'
// tests fix the order and the deck's length (developer builds only)
const seed = launchNumber('seed')
const random = seed === undefined ? Math.random : seededRandom(seed)
const length = launchNumber('length')
function deal(items?: string[]) {
  const deck = newDeck(drill.id, random, items)
  if (!length || items) return deck
  const cards = deck.cards.slice(0, length)
  return { ...deck, cards, size: cards.length }
}

// a plain deck, replaced on each mark, so it stores as it is
const deck = shallowRef(deal())
const flipped = ref(false)
const done = computed(() => deckDone(deck.value))
const item = computed(() => deck.value.cards[deck.value.at])

const landmark = (note: string) =>
  !keys && isLandmark(preferences, drill.id, note)

const count = computed(() => ({
  n: Math.min(deck.value.at + 1, deck.value.cards.length),
  of: deck.value.cards.length,
}))
// the cards gone through and the one showing in the accent; cards that
// came back a second time in the Not yet colour
const strip = computed(() =>
  deck.value.cards.map((_, i) =>
    !done.value && i > deck.value.at
      ? ('todo' as const)
      : i >= deck.value.size
        ? ('again' as const)
        : ('right' as const),
  ),
)

const turn = () => {
  if (!done.value) flipped.value = !flipped.value
}
function mark(knew: boolean) {
  if (!flipped.value || done.value) return
  deck.value = markCard(deck.value, knew)
  flipped.value = false
  if (deckDone(deck.value))
    void drillResults.add(deckResult(deck.value)).catch((error) => {
      // the deck still ends; it only isn't counted as played
      console.log(`[flash cards] could not store the deck: ${String(error)}`)
    })
}
function again() {
  deck.value = deal(notYetCards(deck.value))
  flipped.value = false
}
const close = () => goBack('exercises')
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="onShown" @navigatedFrom="taskIn = undefined">
    <GridLayout rows="auto, *, auto" class="flash">
      <GameBar
        row="0"
        :title="`${drill.title} · Flash cards`"
        count="Card"
        :question="count"
        :strip="strip"
        @close="close"
      >
        <template #title>
          <TopicSwitcher
            :topic="drill.id"
            mode="cards"
            :text="`${drill.title} · Flash cards`"
            titleClass="game-bar-name"
          />
        </template>
      </GameBar>
      <ScrollView row="1">
        <StackLayout class="flash-body">
          <DeckEnd
            v-if="done"
            :drill="drill.id"
            :knew="knewCount(deck)"
            :of="deck.size"
            :notYet="notYetCards(deck)"
            :cameBack="cameBackLine(deck)"
          />
          <template v-else-if="item">
            <FlashCard
              :key="deck.at"
              :drill="drill.id"
              :item="item"
              :flipped="flipped"
              :landmark="landmark(item)"
              @turn="turn"
            />
            <Label
              v-if="!flipped"
              :text="keys ? 'Which key is this?' : 'Which note is this?'"
              class="flash-ask"
            />
          </template>
        </StackLayout>
      </ScrollView>
      <!-- the buttons keep one place at the bottom, in reach of the thumb,
           on both faces of the card and at the deck's end -->
      <GridLayout v-if="done || item" row="2" class="flash-actions">
        <StackLayout v-if="done">
          <Button
            v-if="notYetCards(deck).length"
            kind="primary"
            label="Go through these again"
            @press="again"
          />
          <Button
            :kind="notYetCards(deck).length ? 'ghost' : 'primary'"
            label="Done"
            :class="{ 'flash-done': notYetCards(deck).length }"
            @press="close"
          />
        </StackLayout>
        <Button
          v-else-if="!flipped"
          kind="ghost"
          label="Show answer"
          @press="turn"
        />
        <GridLayout v-else columns="*, 12, *">
          <Button col="0" kind="ghost" label="Not yet" @press="mark(false)" />
          <Button col="2" kind="primary" label="Knew it" @press="mark(true)" />
        </GridLayout>
      </GridLayout>
    </GridLayout>
  </Page>
</template>

<style>
.flash {
  padding-bottom: 16;
}
.flash-body {
  padding: 20 16 16 16;
}
.flash-actions {
  padding: 12 16 0 16;
}
.flash-done {
  margin-top: 10;
}
.flash-ask {
  margin-top: 16;
  font-size: 15;
  color: var(--ink-2);
  horizontal-align: center;
}
</style>
