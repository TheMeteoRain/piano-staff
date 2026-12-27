<script setup lang="ts">
// A topic's flash cards, full screen (FEATURES.md › Flash cards): the game
// bar (the topic as the switcher, "Card 4 of 15", one progress segment per
// card, no timer, nothing ever marked wrong), then one large card; on a
// phone the answer buttons are fixed at the bottom of the screen. Show
// answer, Space or a tap turns it; Not yet and Knew it (← →) mark it and
// the next card slides in. A Not yet card comes back once at the end. The
// finished deck is stored as played (never as the topic's score) and the
// end card says how many came back and offers the Not yet cards again. Escape closes.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  deckDone,
  deckResult,
  drill as findDrill,
  isLandmark,
  cameBackLine,
  knewCount,
  markCard,
  newDeck,
  notYetCards,
  type Drill,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useOnPhone } from '@/shared/lib/on-phone'
import { Button } from '@/shared/ui/button'
import { GameBar } from '@/widgets/game-bar'
import { TopicSwitcher } from '@/widgets/topic-switcher'
import DeckEnd from './DeckEnd.vue'
import FlashCard from './FlashCard.vue'

const route = useRoute()
const router = useRouter()
const onPhone = useOnPhone()
const { drillResults, preferences, countUsage } = useAdapters()
// the route lets only topics in
const drill = findDrill(String(route.params.drill)) as Drill
const keys = drill.kind === 'keys'

// a plain deck, replaced on each mark, so it stores as it is
const deck = shallowRef(newDeck(drill.id, Math.random))
const flipped = ref(false)
const done = computed(() => deckDone(deck.value))
const item = computed(() => deck.value.cards[deck.value.at])

const landmark = (note: string) =>
  !keys && isLandmark(preferences, drill.id, note)

const count = computed(() => ({
  n: Math.min(deck.value.at + 1, deck.value.cards.length),
  of: deck.value.cards.length,
}))
// the cards gone through and the one showing, in the accent; cards that
// came back a second time in the Not yet colour
const strip = computed(() =>
  deck.value.cards.map((_, i) =>
    !done.value && i > deck.value.at
      ? ('todo' as const)
      : i < deck.value.size
        ? ('right' as const)
        : ('again' as const),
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
      console.warn('Could not store the deck', error)
    })
}
function again() {
  deck.value = newDeck(drill.id, Math.random, notYetCards(deck.value))
  flipped.value = false
}
const close = () => void router.push({ name: 'exercises' })
// the marked card goes at once; only the next one moves
const leaveAtOnce = (_: Element, done: () => void) => done()

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'Escape') return close()
  if (e.key === ' ' && !done.value) {
    // the focused button would act on the key too
    e.preventDefault()
    turn()
  } else if (e.key === 'ArrowLeft') mark(false)
  else if (e.key === 'ArrowRight') mark(true)
}
onMounted(() => {
  countUsage('flash-cards-opened', drill.id)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="mx-auto flex h-full max-w-[1116px] flex-col">
    <GameBar
      :title="drill.title"
      subtitle="Flash cards"
      count="Card"
      :question="count"
      :strip="strip"
      class="shrink-0"
      @close="close"
    >
      <template #title>
        <TopicSwitcher :topic="drill.id" mode="cards"
          >{{ drill.title
          }}<span class="@rail/shell:hidden">
            · Flash cards</span
          ></TopicSwitcher
        >
      </template>
    </GameBar>

    <div
      :class="
        onPhone && 'flex-1 pb-[max(16px,env(safe-area-inset-bottom))]'
      "
      class="mx-auto mt-5 flex w-full max-w-[520px] flex-col items-center @rail/shell:mt-[54px]"
    >
      <DeckEnd
        v-if="done"
        :drill="drill.id"
        :knew="knewCount(deck)"
        :of="deck.size"
        :came-back="cameBackLine(deck)"
        :not-yet="notYetCards(deck)"
      />
      <template v-else-if="item">
        <Transition
          enter-from-class="translate-x-16 opacity-0"
          enter-active-class="transition-[translate,opacity] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]"
          @leave="leaveAtOnce"
        >
          <FlashCard
            :key="deck.at"
            :drill="drill.id"
            :item="item"
            :flipped="flipped"
            :landmark="landmark(item)"
            class="w-full"
            @turn="turn"
          />
        </Transition>

        <!-- kept (unseen) on the back too, so the buttons under the card
             never jump when it turns -->
        <p
          :class="[
            'mt-4 text-body text-ink-2 @rail/shell:mt-[18px]',
            { invisible: flipped },
          ]"
          :aria-hidden="flipped || undefined"
        >
          {{ keys ? 'Which key is this?' : 'Which note is this?' }}
        </p>
      </template>
      <!-- on a phone the buttons keep one place at the bottom, in reach of
           the thumb, on both faces of the card and at the deck's end;
           elsewhere they sit under the card -->
      <div
        v-if="done || item"
        :class="[
          'flex w-full flex-col items-center',
          onPhone ? 'mt-auto pt-4' : done ? 'mt-[18px]' : 'mt-3',
        ]"
      >
        <div
          v-if="done"
          :class="['flex gap-2.5', onPhone ? 'w-full flex-col' : 'flex-row']"
        >
          <Button
            v-if="notYetCards(deck).length"
            kind="primary"
            label="Go through these again"
            size="touch"
            :class="onPhone ? 'w-full' : 'h-10 pointer-coarse:h-11'"
            @press="again"
          />
          <Button
            :kind="notYetCards(deck).length ? 'ghost' : 'primary'"
            label="Done"
            size="touch"
            :class="onPhone ? 'w-full' : 'h-10 pointer-coarse:h-11'"
            @press="close"
          />
        </div>
        <template v-else-if="!flipped">
          <Button
            kind="ghost"
            size="touch"
            label="Show answer"
            :class="onPhone ? 'w-full' : 'h-10 pointer-coarse:h-11'"
            @press="turn"
          />
          <p
            class="mt-3 hidden text-label font-normal text-ink-2 pointer-fine:block"
          >
            Space to turn the card
          </p>
        </template>
        <template v-else>
          <div
            :class="['gap-3', onPhone ? 'grid w-full grid-cols-2' : 'flex']"
          >
            <Button
              kind="ghost"
              size="touch"
              label="Not yet"
              :class="!onPhone && 'h-10 pointer-coarse:h-11'"
              @press="mark(false)"
            />
            <Button
              kind="primary"
              size="touch"
              label="Knew it"
              :class="!onPhone && 'h-10 pointer-coarse:h-11'"
              @press="mark(true)"
            />
          </div>
          <p
            class="mt-3 hidden text-label font-normal text-ink-2 pointer-fine:block"
          >
            ← Not yet · Knew it →
          </p>
        </template>
      </div>
    </div>
  </div>
</template>
