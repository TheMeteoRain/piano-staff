<script setup lang="ts">
// Exercises as a deck, as on the web phone (FEATURES.md › Exercises as a
// deck, look C): one card per drill, its neighbours peeking at the sides.
// Left and right move between the drills of a topic, up and down between
// the topics; the gesture locks to one axis after 10pt and a drag within
// 30° of neither does nothing. Drills loop within a topic; topics stop at
// the first and last. The topic button above the card opens the topics as
// a bottom sheet (the web's dropdown menu; a sheet is Android's own way).
// The row under the card names the drills either side. A tap on a drill's
// card opens its modes (TopicSheet), or starts its only mode; a tap on a
// peeking card moves to it. Every card is `cardHeight` tall, so nothing
// moves between drills or topics.
import { computed, nextTick, ref } from 'nativescript-vue'
import {
  CoreTypes,
  type TouchGestureEventData,
  type View,
} from '@nativescript/core'
import {
  DECK_TOPICS,
  howItWorks,
  lastResult,
  modesInOrder,
  roundLine,
  type DeckItem,
  type DrillId,
  type DrillResult,
} from '@piano-staff/core'
import { openTopic } from '@/entities/drill'
import { openPage } from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon, type IconName } from '@/shared/ui/icon'
import DeckCard from './DeckCard.vue'
import TopicSheet from './TopicSheet.vue'

const props = defineProps<{
  results: DrillResult[]
  /** the drill the deck opens on (Suggested next) */
  start?: DrillId
  cardHeight: number
}>()

const ICONS: IconName[] = ['music', 'hash', 'keyboard-music', 'file-text']
const EASE = CoreTypes.AnimationCurve.cubicBezier(0.2, 0.8, 0.2, 1)

const startAt = DECK_TOPICS.findIndex((t) =>
  t.items.some((i) => i.id === props.start),
)
const topicIndex = ref(Math.max(startAt, 0))
const topic = computed(() => DECK_TOPICS[topicIndex.value]!)
const items = computed(() => topic.value.items)
const count = computed(() => items.value.length)
// a two-drill topic lays each card out twice so both neighbours can peek
const slots = computed(() =>
  count.value === 2 ? [...items.value, ...items.value] : items.value,
)
const slot = ref(
  startAt < 0
    ? 0
    : DECK_TOPICS[startAt]!.items.findIndex((i) => i.id === props.start),
)
const wrap = (i: number, n: number) => ((i % n) + n) % n
const index = computed(() => slot.value % count.value)
const neighbour = (step: number) =>
  count.value > 1
    ? items.value[wrap(index.value + step, count.value)]
    : undefined
const prev = computed(() => neighbour(-1))
const next = computed(() => neighbour(1))
/** Where a slot sits from the current card: 0 the card, ±1 the peeks. */
function offset(s: number) {
  const n = slots.value.length
  const o = wrap(s - slot.value, n)
  return o > n / 2 ? o - n : o
}

const result = (item: DeckItem) =>
  item.drill && lastResult(props.results, item.drill.id)

const roundLength = usePreference('roundLength')
const answerSeconds = usePreference('noteAnswerSeconds')
const ownPace = usePreference('ownPace')
const settings = computed(() => ({
  roundLength: roundLength.value,
  noteAnswerSeconds: answerSeconds.value,
  ownPace: ownPace.value,
}))

// ---- placing the cards ------------------------------------------------

const width = ref(0)
const cardWidth = computed(() => Math.max(width.value - 64, 0))
const cards = new Map<number, View>()
const layer = ref<{ nativeView: View }>()
// a card's view by its slot; the map is cleared when the topic changes, so
// the old topic's cards (unset after the new ones are set) are left alone
function setCard(s: number, el: unknown) {
  const view = (el as { $el?: { nativeView?: View } } | null)?.$el?.nativeView
  if (view) cards.set(s, view)
}

/** Puts every card at its place round the loop, `dx` along with the
 * finger; cards that wrap round to the other side jump there. */
function place(dx = 0, from?: Map<number, number>) {
  for (const [s, view] of cards) {
    const o = offset(s)
    const x = o * (cardWidth.value + 16) + dx
    const scaleY = o === 0 ? 1 : 0.875
    const was = from?.get(s)
    if (was === undefined || Math.abs(o - was) > 1) {
      view.translateX = x
      view.scaleY = scaleY
    } else
      void view
        .animate({
          translate: { x, y: 0 },
          scale: { x: 1, y: scaleY },
          duration: 300,
          curve: EASE,
        })
        .catch(() => {})
  }
}
function onLayout(e: { object: View }) {
  const w = e.object.getActualSize().width
  if (w === width.value) return
  width.value = w
  void nextTick(() => place())
}

/** Moves `step` drills on, round the loop. */
function go(step: number) {
  if (count.value < 2 || !step) return place(0, offsets())
  const before = offsets()
  slot.value = wrap(slot.value + step, slots.value.length)
  place(0, before)
}
const offsets = () => new Map([...cards.keys()].map((s) => [s, offset(s)]))

function goTopic(t: number) {
  const view = layer.value?.nativeView
  if (t < 0 || t >= DECK_TOPICS.length || t === topicIndex.value) {
    void view?.animate({
      translate: { x: 0, y: 0 },
      opacity: 1,
      duration: 300,
      curve: EASE,
    })
    return
  }
  const from = t > topicIndex.value ? 1 : -1
  cards.clear()
  topicIndex.value = t
  slot.value = 0
  void nextTick(() => {
    place()
    const view = layer.value?.nativeView
    if (!view) return
    // the new topic comes in 24pt from the side the finger came from
    view.translateY = from * 24
    view.opacity = 0
    void view.animate({
      translate: { x: 0, y: 0 },
      opacity: 1,
      duration: 200,
      curve: EASE,
    })
  })
}

// ---- the swipe ----------------------------------------------------------

const LOCK_AFTER = 10
const ANGLE = 30
const COMMIT = 50
let drag: { x: number; y: number; axis?: 'x' | 'y' | 'none' } | undefined
let dx = 0
let dy = 0

function touch(e: TouchGestureEventData) {
  const x = e.getX()
  const y = e.getY()
  if (e.action === 'down') {
    drag = { x, y }
    dx = dy = 0
    return
  }
  if (!drag) return
  const mx = x - drag.x
  const my = y - drag.y
  if (e.action === 'move') {
    if (!drag.axis) {
      if (Math.hypot(mx, my) < LOCK_AFTER) return
      const angle = (Math.atan2(Math.abs(my), Math.abs(mx)) * 180) / Math.PI
      drag.axis = angle <= ANGLE ? 'x' : angle >= 90 - ANGLE ? 'y' : 'none'
    }
    // a one-drill topic does not move sideways; past the first or last
    // topic the deck gives a little and holds
    if (drag.axis === 'x') {
      dx = count.value > 1 ? mx : 0
      place(dx)
    } else if (drag.axis === 'y') {
      const t = topicIndex.value + (my < 0 ? 1 : -1)
      dy = my * (t < 0 || t >= DECK_TOPICS.length ? 0.1 : 0.4)
      const view = layer.value?.nativeView
      if (view) {
        view.translateY = dy
        view.opacity = 1 - Math.min(Math.abs(dy) / 300, 0.4)
      }
    }
    return
  }
  const axis = drag.axis
  drag = undefined
  if (e.action === 'cancel') return goTopic(-1)
  if (!axis) return tapAt(x)
  if (axis === 'x') go(Math.abs(dx) > COMMIT ? (dx < 0 ? 1 : -1) : 0)
  // a swipe up brings the next topic in from below
  else if (axis === 'y')
    goTopic(
      Math.abs(dy) > COMMIT * 0.4 ? topicIndex.value + (dy < 0 ? 1 : -1) : -1,
    )
}

// the card whose modes the sheet offers
const chosen = ref<DeckItem>()
const sheetOpen = ref(false)

/** A tap on the card asks for its modes; a tap on a peek moves to it. */
function tapAt(x: number) {
  const left = (width.value - cardWidth.value) / 2
  if (x < left) return go(-1)
  if (x > left + cardWidth.value) return go(1)
  const item = items.value[index.value]!
  if (!item.drill) return
  const modes = modesInOrder(item.drill.id)
  if (modes.length === 1) return openTopic(item.drill.id, modes[0]!)
  chosen.value = item
  sheetOpen.value = true
}
const openSheet = (item: DeckItem) =>
  openPage('cheat-sheet', 'exercises', { props: { sheet: item.id } })

const menuOpen = ref(false)
function pickTopic(t: number) {
  menuOpen.value = false
  goTopic(t)
}
</script>

<template>
  <StackLayout>
    <GridLayout
      columns="auto, auto, auto"
      horizontalAlignment="left"
      class="deck-topic"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="`Topic: ${topic.name}`"
      testID="deck-topic"
      @tap="menuOpen = true"
    >
      <Icon
        col="0"
        :name="ICONS[topicIndex]!"
        :size="18"
        class="deck-topic-icon"
      />
      <Label col="1" :text="topic.name" class="deck-topic-name" />
      <Icon col="2" name="chevron-down" :size="16" class="deck-topic-chevron" />
    </GridLayout>

    <GridLayout
      :height="cardHeight + 8"
      class="deck-area"
      @touch="touch"
      @layoutChanged="onLayout"
    >
      <GridLayout ref="layer" :key="topic.name">
        <DeckCard
          v-for="(item, s) in slots"
          :key="s"
          :ref="(el: unknown) => setCard(s, el)"
          :width="cardWidth"
          :height="cardHeight"
          horizontalAlignment="center"
          verticalAlignment="center"
          :accessibilityHidden="s !== slot"
          :item="item"
          :result="result(item)"
          :how="howItWorks(item, settings)"
          :round="roundLine(item, settings)"
          @open="openSheet(item)"
        />
      </GridLayout>
    </GridLayout>

    <GridLayout columns="150, *, 150" class="deck-row" testID="deck-row">
      <GridLayout
        v-if="prev"
        col="0"
        columns="auto, *"
        class="deck-side"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`Previous: ${prev.short}`"
        @tap="go(-1)"
      >
        <Icon col="0" name="chevron-left" :size="16" class="deck-side-icon" />
        <Label col="1" :text="prev.short" class="deck-side-name" />
      </GridLayout>
      <StackLayout
        v-if="count > 1"
        col="1"
        orientation="horizontal"
        horizontalAlignment="center"
        verticalAlignment="center"
        accessibilityHidden="true"
      >
        <StackLayout
          v-for="(item, i) in items"
          :key="item.id"
          :class="['deck-dot', { 'deck-dot-on': i === index }]"
        />
      </StackLayout>
      <GridLayout
        v-if="next"
        col="2"
        columns="*, auto"
        class="deck-side"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`Next: ${next.short}`"
        @tap="go(1)"
      >
        <Label
          col="0"
          :text="next.short"
          class="deck-side-name deck-side-end"
        />
        <Icon col="1" name="chevron-right" :size="16" class="deck-side-icon" />
      </GridLayout>
    </GridLayout>

    <TopicSheet
      v-if="chosen?.drill"
      v-model:open="sheetOpen"
      :drill="chosen.drill"
      :name="chosen.name"
      :line="chosen.line"
      :result="result(chosen)"
    />
    <BottomSheet v-model:open="menuOpen">
      <StackLayout>
        <GridLayout
          v-for="(t, i) in DECK_TOPICS"
          :key="t.name"
          columns="30, *, auto, 28"
          :class="['deck-menu-row', { 'deck-menu-on': i === topicIndex }]"
          accessible="true"
          accessibilityRole="button"
          :accessibilityLabel="t.name"
          :accessibilityState="i === topicIndex ? 'selected' : undefined"
          @tap="pickTopic(i)"
        >
          <Icon
            col="0"
            :name="ICONS[i]!"
            :size="18"
            :class="i === topicIndex ? 'deck-menu-icon-on' : 'deck-menu-icon'"
          />
          <Label col="1" :text="t.name" class="deck-menu-name" />
          <Label
            col="2"
            :text="String(t.items.length)"
            class="deck-menu-count"
          />
          <Icon
            v-if="i === topicIndex"
            col="3"
            name="check"
            :size="16"
            class="deck-menu-check"
          />
        </GridLayout>
      </StackLayout>
    </BottomSheet>
  </StackLayout>
</template>

<style>
.deck-topic {
  margin: 0 16;
  height: 44;
  padding: 0 12;
  border-radius: var(--rounded-control);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.deck-topic-icon {
  vertical-align: center;
  color: var(--accent);
}
.deck-topic-name {
  margin: 0 8;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.deck-topic-chevron {
  vertical-align: center;
  color: var(--ink-2);
}
.deck-area {
  margin-top: 12;
}
.deck-row {
  margin: 16 16 0 16;
  height: 44;
}
.deck-side {
  padding: 0 12;
  border-radius: var(--rounded-control);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.deck-side-icon {
  vertical-align: center;
  color: var(--ink-2);
}
.deck-side-name {
  margin: 0 4;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink);
}
.deck-side-end {
  text-align: right;
}
.deck-dot {
  width: 6;
  height: 6;
  margin: 0 3;
  border-radius: 3;
  background-color: var(--ink-2);
}
.deck-dot-on {
  width: 18;
  background-color: var(--accent);
}
.deck-menu-row {
  height: 48;
  padding: 0 10;
  border-radius: var(--rounded-control);
}
.deck-menu-on {
  background-color: var(--accent-soft);
}
.deck-menu-icon,
.deck-menu-icon-on,
.deck-menu-check {
  vertical-align: center;
  color: var(--ink-2);
}
.deck-menu-icon-on,
.deck-menu-check {
  color: var(--accent);
}
.deck-menu-name {
  vertical-align: center;
  font-size: 16;
  color: var(--ink);
}
.deck-menu-on .deck-menu-name {
  font-family: Figtree-SemiBold;
}
.deck-menu-count {
  margin-right: 8;
  vertical-align: center;
  font-size: 13;
  color: var(--ink-2);
}
</style>
