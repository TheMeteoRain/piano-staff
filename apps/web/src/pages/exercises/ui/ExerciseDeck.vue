<script setup lang="ts">
// Exercises as a deck on a phone (FEATURES.md › Exercises as a deck, look
// C): one card per drill, its neighbours peeking at the sides. Left and
// right move between the drills of a topic, up and down between the topics;
// the gesture locks to one axis after 10px and a drag within 30° of neither
// does nothing. Drills loop within a topic, so both neighbours always peek;
// topics stop at the first and last. The topic button above the card opens
// a menu of the topics; the row under it names the drills either side.
// Both are 40px tall and take taps 44px tall on touch.
// Arrow keys move the same way. Each drill's card says how it works and how
// long a round is, from Settings; each cheat sheet's, what it shows. A tap
// on a drill's card opens its modes in a sheet (TopicSheet), or starts its
// only mode; a swipe never does. Every card has the tallest card's height,
// so the button, the card's bottom line and the row stay put across drills
// and topics.
import { computed, ref, useTemplateRef } from 'vue'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import {
  DECK_TOPICS,
  howItWorks as howText,
  lastResult,
  roundLine as roundText,
  type DeckItem as Item,
  type DrillId,
  type DrillResult,
} from '@piano-staff/core'
import { usePreference } from '@/shared/lib/preferences'
import { Icon, type IconName } from '@/shared/ui/icon'
import DeckCard from './DeckCard.vue'
import TopicSheet from './TopicSheet.vue'

const props = defineProps<{
  results: DrillResult[]
  /** the drill the deck opens on (Suggested next) */
  start?: DrillId
}>()

interface Topic {
  name: string
  icon: IconName
  items: Item[]
}

const ICONS: IconName[] = ['music', 'hash', 'keyboard-music', 'file-text']
const TOPIC_LIST: Topic[] = DECK_TOPICS.map((t, i) => ({
  ...t,
  icon: ICONS[i]!,
}))

const ALL_ITEMS = TOPIC_LIST.flatMap((t) => t.items)

const startAt = TOPIC_LIST.findIndex((t) =>
  t.items.some((i) => i.id === props.start),
)
const topicIndex = ref(Math.max(startAt, 0))
const topic = computed(() => TOPIC_LIST[topicIndex.value]!)
const items = computed(() => topic.value.items)
const count = computed(() => items.value.length)
// the cards laid out in a loop; a two-drill topic lays each out twice so
// both neighbours can peek
const slots = computed(() =>
  count.value === 2 ? [...items.value, ...items.value] : items.value,
)
const slot = ref(
  startAt < 0
    ? 0
    : TOPIC_LIST[startAt]!.items.findIndex((i) => i.id === props.start),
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
// cards that wrap round to the other side jump there without sliding
const jumping = ref(new Set<number>())
// which way the new topic comes in: 1 from below, -1 from above
const enterFrom = ref(1)
const menuOpen = ref(false)
// the card whose modes the sheet offers
const chosen = ref<Item>()
const sheetOpen = ref(false)
function choose(item: Item) {
  chosen.value = item
  sheetOpen.value = true
}

const result = (item: Item) =>
  item.drill && lastResult(props.results, item.drill.id)

const deckEl = useTemplateRef('deckEl')
// a card that slides out or leaves takes no focus with it: the deck keeps
// it, so the arrow keys go on working
function keepFocus() {
  if (deckEl.value?.contains(document.activeElement)) deckEl.value.focus()
}
// a press on the topic sliding out focuses the deck, not a card about to go
const leaving = (el: Element) => ((el as HTMLElement).inert = true)

/** Moves `step` drills on, round the loop. */
function go(step: number) {
  if (count.value < 2 || !step) return
  keepFocus()
  const before = slots.value.map((_, s) => offset(s))
  slot.value = wrap(slot.value + step, slots.value.length)
  jumping.value = new Set(
    before.flatMap((o, s) => (Math.abs(offset(s) - o) > 1 ? [s] : [])),
  )
  requestAnimationFrame(() =>
    requestAnimationFrame(() => (jumping.value = new Set())),
  )
}
function goTopic(t: number) {
  if (t < 0 || t >= TOPIC_LIST.length || t === topicIndex.value) return
  keepFocus()
  enterFrom.value = t > topicIndex.value ? 1 : -1
  topicIndex.value = t
  slot.value = 0
}

// ---- how it works -------------------------------------------------------

const roundLength = usePreference('roundLength')
const answerSeconds = usePreference('noteAnswerSeconds')
const ownPace = usePreference('ownPace')
const settings = () => ({
  roundLength: roundLength.value,
  noteAnswerSeconds: answerSeconds.value,
  ownPace: ownPace.value,
})
const howItWorks = (item: Item) => howText(item, settings())
const roundLine = (item: Item) => roundText(item, settings())

// ---- the swipe ----------------------------------------------------------

const LOCK_AFTER = 10
const ANGLE = 30
const COMMIT = 50
const drag = ref<{
  id: number
  x: number
  y: number
  axis?: 'x' | 'y' | 'none'
} | null>(null)
const dx = ref(0)
const dy = ref(0)
let swallowClick = false

function down(e: PointerEvent) {
  if (drag.value || e.button > 0) return
  swallowClick = false
  drag.value = { id: e.pointerId, x: e.clientX, y: e.clientY }
}

function move(e: PointerEvent) {
  const d = drag.value
  if (!d || e.pointerId !== d.id) return
  const mx = e.clientX - d.x
  const my = e.clientY - d.y
  if (!d.axis) {
    if (Math.hypot(mx, my) < LOCK_AFTER) return
    const angle = (Math.atan2(Math.abs(my), Math.abs(mx)) * 180) / Math.PI
    d.axis = angle <= ANGLE ? 'x' : angle >= 90 - ANGLE ? 'y' : 'none'
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
  }
  // a one-drill topic does not move sideways; past the first or last topic
  // the deck gives a little and holds
  if (d.axis === 'x') {
    dx.value = count.value > 1 ? mx : 0
  } else if (d.axis === 'y') {
    const t = topicIndex.value + (my < 0 ? 1 : -1)
    dy.value = my * (t < 0 || t >= TOPIC_LIST.length ? 0.1 : 0.4)
  }
}

function up(e: PointerEvent) {
  const d = drag.value
  if (!d || e.pointerId !== d.id) return
  if (d.axis) swallowClick = true
  if (e.type === 'pointerup') {
    if (d.axis === 'x' && Math.abs(dx.value) > COMMIT) go(dx.value < 0 ? 1 : -1)
    // a swipe up brings the next topic in from below
    if (d.axis === 'y' && Math.abs(dy.value) > COMMIT * 0.4)
      goTopic(topicIndex.value + (dy.value < 0 ? 1 : -1))
  }
  drag.value = null
  dx.value = 0
  dy.value = 0
}

// a swipe that started on a button or a link does not also press it
function click(e: MouseEvent) {
  if (!swallowClick) return
  swallowClick = false
  e.preventDefault()
  e.stopPropagation()
}

function key(e: KeyboardEvent) {
  const moves: Record<string, () => void> = {
    ArrowLeft: () => go(-1),
    ArrowRight: () => go(1),
    ArrowUp: () => goTopic(topicIndex.value - 1),
    ArrowDown: () => goTopic(topicIndex.value + 1),
  }
  const run = moves[e.key]
  if (!run) return
  e.preventDefault()
  run()
}

const dragging = computed(() => !!drag.value?.axis)
const announce = computed(
  () =>
    `${items.value[index.value]!.name}, ${index.value + 1} of ${count.value}, ${topic.value.name}`,
)

const CARD =
  'relative flex flex-col rounded-card border border-hair bg-card p-4'
const SIDE =
  'relative flex h-10 w-[150px] min-w-0 items-center gap-1 rounded-control border border-hair bg-card px-3 text-meta font-semibold text-ink transition-colors duration-150 active:bg-thumb pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5'
</script>

<template>
  <div class="flex flex-col">
    <DropdownMenuRoot v-model:open="menuOpen" :modal="false">
      <DropdownMenuTrigger
        :aria-label="`Topic: ${topic.name}`"
        data-testid="deck-topic"
        :class="[
          'relative flex h-10 w-fit items-center gap-2 rounded-control border px-3 transition-colors duration-150 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5',
          menuOpen
            ? 'border-transparent bg-accent-soft'
            : 'border-hair bg-card active:bg-thumb',
        ]"
      >
        <Icon :name="topic.icon" :size="18" class="text-accent" />
        <span class="text-body font-semibold text-ink">{{ topic.name }}</span>
        <Icon
          name="chevron-down"
          :size="16"
          :class="[
            'text-ink-2 transition-transform duration-200',
            menuOpen && 'rotate-180',
          ]"
        />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          side="bottom"
          align="start"
          :side-offset="6"
          class="z-50 flex w-[260px] flex-col rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
        >
          <DropdownMenuItem
            v-for="(t, i) in TOPIC_LIST"
            :key="t.name"
            role="menuitemradio"
            :aria-checked="i === topicIndex"
            :class="[
              'flex h-11 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-body text-ink outline-none data-highlighted:bg-accent-soft',
              i === topicIndex && 'bg-accent-soft font-semibold',
            ]"
            @select="goTopic(i)"
          >
            <Icon
              :name="t.icon"
              :size="18"
              :class="i === topicIndex ? 'text-accent' : 'text-ink-2'"
            />
            <span class="min-w-0 flex-1 truncate">{{ t.name }}</span>
            <span class="text-meta font-normal text-ink-2">{{
              t.items.length
            }}</span>
            <Icon
              name="check"
              :size="16"
              :class="['text-accent', i !== topicIndex && 'opacity-0']"
            />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>

    <div class="mt-3 flex flex-col" @keydown="key">
      <!-- the deck runs to the window's edges so both neighbours peek -->
      <div
        role="group"
        aria-roledescription="deck"
        :aria-label="topic.name"
        tabindex="0"
        ref="deckEl"
        data-testid="deck"
        :data-topic="topic.name"
        :data-drill="items[index]!.id"
        class="-mx-4 touch-none overflow-hidden rounded-card py-1 outline-none select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @click.capture="click"
      >
        <div
          :class="[
            'grid grid-cols-[minmax(0,1fr)] ease-[cubic-bezier(.2,.8,.2,1)]',
            !dragging && 'transition-[translate,opacity] duration-300',
          ]"
          :style="{
            translate: `0 ${dy}px`,
            opacity: 1 - Math.min(Math.abs(dy) / 300, 0.4),
          }"
        >
          <!-- every card of every topic, unseen in one cell, so the deck
               takes the tallest card's height and keeps it -->
          <div
            aria-hidden="true"
            inert
            class="invisible grid grid-cols-[minmax(0,1fr)] px-8 [grid-area:1/1]"
          >
            <div
              v-for="item in ALL_ITEMS"
              :key="item.id"
              :class="[CARD, '[grid-area:1/1]']"
            >
              <DeckCard
                sizer
                :item="item"
                :result="result(item)"
                :how="howItWorks(item)"
                :round="roundLine(item)"
              />
            </div>
          </div>
          <Transition
            mode="out-in"
            enter-active-class="transition-[translate,opacity] duration-200 ease-[cubic-bezier(.2,.8,.2,1)]"
            leave-active-class="transition-[translate,opacity] duration-150 ease-in"
            :enter-from-class="
              enterFrom > 0
                ? 'opacity-0 translate-y-6'
                : 'opacity-0 -translate-y-6'
            "
            :leave-to-class="
              enterFrom > 0
                ? 'opacity-0 -translate-y-6'
                : 'opacity-0 translate-y-6'
            "
            @before-leave="leaving"
          >
            <!-- every card in one cell, each placed by its offset round the loop -->
            <div
              :key="topic.name"
              class="grid grid-cols-[minmax(0,1fr)] px-8 [grid-area:1/1]"
            >
              <div
                v-for="(item, s) in slots"
                :key="s"
                :aria-hidden="s !== slot || undefined"
                :data-card="item.id"
                :class="[
                  CARD,
                  'shadow-rest ease-[cubic-bezier(.2,.8,.2,1)] [grid-area:1/1]',
                  dragging || jumping.has(s)
                    ? 'transition-[scale] duration-300'
                    : 'transition-[scale,translate] duration-300',
                  s !== slot && 'scale-y-[.875]',
                ]"
                :style="{
                  translate: `calc(${offset(s)} * (100% + 16px) + ${dx}px) 0`,
                }"
                @click="s !== slot && go(offset(s))"
              >
                <DeckCard
                  :inert="s !== slot"
                  :item="item"
                  :result="result(item)"
                  :how="howItWorks(item)"
                  :round="roundLine(item)"
                  @choose="choose(item)"
                />
              </div>
            </div>
          </Transition>
        </div>
      </div>

      <div
        class="mt-4 flex items-center justify-between gap-2"
        data-testid="deck-row"
      >
        <button
          v-if="prev"
          type="button"
          :aria-label="`Previous: ${prev.short}`"
          :class="SIDE"
          @click="go(-1)"
        >
          <Icon name="chevron-left" :size="16" class="shrink-0 text-ink-2" />
          <span class="truncate">{{ prev.short }}</span>
        </button>
        <!-- an empty place keeps the row's height, so nothing moves -->
        <span v-else class="h-10 w-[150px]" />
        <!-- one drill has no place to show -->
        <span
          v-if="count > 1"
          data-testid="deck-dots"
          class="flex items-center gap-1.5"
          aria-hidden="true"
        >
          <span
            v-for="(item, i) in items"
            :key="item.id"
            :data-dot="i === index ? 'current' : undefined"
            :class="[
              'h-1.5 rounded-full transition-[width,background-color] duration-300',
              i === index ? 'w-[18px] bg-accent' : 'w-1.5 bg-ink-2',
            ]"
          />
        </span>
        <button
          v-if="next"
          type="button"
          :aria-label="`Next: ${next.short}`"
          :class="[SIDE, 'justify-end']"
          @click="go(1)"
        >
          <span class="truncate">{{ next.short }}</span>
          <Icon name="chevron-right" :size="16" class="shrink-0 text-ink-2" />
        </button>
        <span v-else class="h-10 w-[150px]" />
      </div>
      <p class="sr-only" aria-live="polite">{{ announce }}</p>
    </div>
    <TopicSheet
      v-if="chosen?.drill"
      v-model:open="sheetOpen"
      :drill="chosen.drill"
      :name="chosen.name"
      :line="chosen.line"
      :result="result(chosen)"
    />
  </div>
</template>
