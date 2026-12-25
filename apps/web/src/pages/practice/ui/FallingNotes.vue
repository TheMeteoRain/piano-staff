<script setup lang="ts">
// The falling-notes view (DESIGN.md, Falling-Notes View): the piece's notes
// fall towards the on-screen piano, each on its key's column, its length
// its duration, the right hand in the accent and the left in teal. Time
// runs upwards: the bar on the hit line is the one playing. Bar lines carry
// their numbers; the loop's bars are tinted and its end is a dashed line,
// past which notes fade. The hand that isn't the learner's to play (muted, or
// played by the app in wait mode) stays at 30%, unnamed, and lights no keys.
// In wait mode the notes rest on the hit line, the keys to play take the
// correct tint and ring, a pill above the hit line names them, and a wrong
// key lights in ember while it is held.
// Playback from the very start (and, with Get ready after a pause on, from
// anywhere) first plays the lead-in measure (DESIGN.md, Lead-in measure):
// the lane runs a bar ahead of the playhead, empty and unnumbered, keys
// unlit, and a pill above the hit line counts its beats down; at rest at
// the start the lane waits at the lead-in's start.
// Drawn on a canvas every frame from the practice state's position.
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import {
  fallingNotes,
  fallingRange,
  handsFaded,
  keyColumn,
  leadIn,
  litKeys,
  loopLabel,
  loopRange,
  midiAnswer,
  notesBetween,
  spell,
  type LoadedScore,
  type PracticeState,
} from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import WaitPill from './WaitPill.vue'
import { vTick } from './tick'

const props = defineProps<{
  score: LoadedScore
  state: PracticeState
  /** percent: the note speed (100 = 120px a second) */
  zoom: number
  mode: 'phone' | 'tablet' | 'desktop'
  /** how far the lane is raised off the top of the screen, in px, while the
   * controls show */
  lift: number
  /** keys the learner played wrong in wait mode, held down now */
  wrong?: number[]
}>()

const canvas = useTemplateRef('canvas')
const notes = computed(() =>
  fallingNotes(props.score.playback.notes, props.score.parts),
)
const longest = computed(() =>
  notes.value.reduce((m, n) => Math.max(m, n.keyMs), 0),
)
// a phone held upright shows four octaves; turning it shows every key
const range = computed(() =>
  fallingRange(notes.value, props.mode === 'phone' ? 4 : undefined),
)
const turnHint = ref(true)
const lead = computed(() => leadIn(props.score.playback))
// how far before the piece's start the lane is
const leadAhead = () =>
  props.state.leadInMs ||
  (!props.state.playing && props.state.positionMs === 0 ? lead.value.ms : 0)
// read only while the pill shows, the lead-in at the held playhead
const beatsLeft = computed(() =>
  Math.ceil(
    props.state.leadInMs /
      leadIn(props.score.playback, props.state.positionMs).beatMs,
  ),
)
const columns = computed(() => {
  const { low, high } = range.value
  const map = new Map<number, ReturnType<typeof keyColumn>>()
  for (let p = low; p <= high; p++) map.set(p, keyColumn(p, low, high))
  return map
})
const faded = computed(() => handsFaded(props.state.hands))
const keys = computed(() => {
  if (props.state.leadInMs > 0) return {}
  const lit: Record<string, 'lit-right' | 'lit-left' | 'correct' | 'wrong'> =
    litKeys(notes.value, props.state.positionMs, longest.value, faded.value)
  for (const p of props.state.waiting?.pitches ?? [])
    lit[midiAnswer(p)] = 'correct'
  for (const p of props.wrong ?? []) lit[midiAnswer(p)] = 'wrong'
  return lit
})
const loop = computed(() =>
  props.state.loop
    ? {
        ...loopRange(props.score.playback, props.state.loop),
        label: loopLabel(props.score.playback, props.state.loop),
        startLabel:
          props.score.playback.measures[props.state.loop.from - 1]!.label,
      }
    : undefined,
)

// the token colours the canvas draws with, read again when the theme changes
const colours = ref<Record<string, string>>({})
function readColours() {
  const style = getComputedStyle(canvas.value!)
  const read = (name: string) => style.getPropertyValue(`--${name}`).trim()
  colours.value = Object.fromEntries(
    [
      'thumb',
      'card',
      'ground',
      'hair-strong',
      'track',
      'ink-2',
      'accent',
      'on-accent',
      'hand-left',
      'on-hand-left',
      'lane-loop',
    ].map((n) => [n, read(n)]),
  )
}

function draw() {
  const el = canvas.value
  if (!el) return
  const dpr = devicePixelRatio
  const width = el.clientWidth
  const height = el.clientHeight
  if (el.width !== Math.round(width * dpr)) el.width = Math.round(width * dpr)
  if (el.height !== Math.round(height * dpr))
    el.height = Math.round(height * dpr)
  const g = el.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  const c = colours.value
  const now = props.state.positionMs - leadAhead()
  const perMs = (0.12 * props.zoom) / 100
  const y = (t: number) => height - (t - now) * perMs
  const { low, high } = range.value
  // during a lead-in the lane is empty up to the playhead
  const from = props.state.leadInMs > 0 ? props.state.positionMs : -Infinity

  // the lane: black-key columns a step darker, guides at B|C and E|F
  const lane = dark() ? c['card']! : c['thumb']!
  g.fillStyle = lane
  g.fillRect(0, 0, width, height)
  for (let p = low; p <= high; p++) {
    const col = columns.value.get(p)!
    if (col.black) {
      g.fillStyle = c['ground']!
      g.fillRect(col.left * width, 0, col.width * width, height)
    } else if (p % 12 === 0 || p % 12 === 5) {
      g.fillStyle = p % 12 === 0 ? c['hair-strong']! : c['track']!
      g.fillRect(Math.round(col.left * width), 0, 1, height)
    }
  }

  // the loop's bars, tinted
  const l = loop.value
  if (l) {
    g.fillStyle = c['lane-loop']!
    const start = Math.max(l.startMs, from)
    if (start < l.endMs)
      g.fillRect(0, y(l.endMs), width, y(start) - y(l.endMs))
  }

  // bar lines and numbers
  g.font = '500 11px Figtree Variable, sans-serif'
  const top = now + height / perMs
  for (const m of props.score.playback.measures) {
    if (m.startMs > top) break
    const by = y(m.startMs)
    if (by < -20 || by > height + 20 || m.startMs < from) continue
    g.fillStyle = c['hair-strong']!
    g.fillRect(0, Math.round(by), width, 1)
    const text = m.label
    const tw = g.measureText(text).width
    // a 16px plate 4px above the line, so low notes never hide the number
    const bottom = Math.min(by - 4, height - 4)
    g.fillStyle = lane
    g.beginPath()
    g.roundRect(3, bottom - 16, tw + 10, 16, 4)
    g.fill()
    g.fillStyle = c['ink-2']!
    g.fillText(text, 8, bottom - 4)
  }

  // the notes
  for (const n of notesBetween(notes.value, now, top, longest.value)) {
    if (n.timeMs < from) continue
    const col = columns.value.get(n.pitch)
    const hand = n.part === 'lh' ? 'lh' : 'rh'
    const muted = faded.value[hand]
    const pastLoop = l && n.timeMs >= l.endMs
    g.globalAlpha = muted ? 0.3 : pastLoop ? 0.32 : 1
    g.fillStyle = hand === 'rh' ? c['accent']! : c['hand-left']!
    if (!col) {
      // outside the keys shown: a 12px chevron 4px inside the lane edge on
      // its side, at the note's start
      const below = n.pitch < low
      const tip = below ? 4 : width - 4
      const back = below ? tip + 6 : tip - 6
      const cy = y(n.timeMs) - 6
      g.strokeStyle = g.fillStyle
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(back, cy - 6)
      g.lineTo(tip, cy)
      g.lineTo(back, cy + 6)
      g.stroke()
      continue
    }
    const inset = col.black ? 1 : 1.5
    const x = col.left * width + inset
    const w = col.width * width - inset * 2
    const yTop = y(n.timeMs + n.keyMs) + 3
    const h = Math.max(4, y(n.timeMs) - yTop)
    g.beginPath()
    g.roundRect(x, yTop, w, h, Math.min(6, w / 2))
    g.fill()
    if (!muted && w >= 17 && props.mode !== 'phone' && h >= 16) {
      g.fillStyle = hand === 'rh' ? c['on-accent']! : c['on-hand-left']!
      g.font = '700 10.5px Figtree Variable, sans-serif'
      const name = spell(midiAnswer(n.pitch).replace(/-?\d+$/, ''))
      g.textAlign = 'center'
      g.fillText(name, x + w / 2, yTop + h - 5)
      g.textAlign = 'left'
      g.font = '500 11px Figtree Variable, sans-serif'
    }
  }
  g.globalAlpha = 1

  // the loop's end: a dashed line
  if (l) {
    const ey = Math.round(y(l.endMs))
    g.strokeStyle = c['accent']!
    g.lineWidth = 1.5
    g.setLineDash([6, 4])
    g.beginPath()
    g.moveTo(0, ey)
    g.lineTo(width, ey)
    g.stroke()
    g.setLineDash([])
  }
  loopEndY.value = l ? y(l.endMs) : undefined
}

const loopEndY = ref<number>()
// everything reactive the drawing reads besides the theme (dark() follows
// readColours): a new array whenever one changes
const scene = computed(() => [
  props.state.positionMs,
  props.state.leadInMs,
  props.state.playing,
  props.zoom,
  props.mode,
  props.score,
  notes.value,
  range.value,
  loop.value,
  faded.value,
  colours.value,
])
// While playing the lane is drawn every frame, right after the practice
// session moved the playhead in the same frame. Otherwise it is drawn once
// on the next frame after something it shows changed (the scene, the
// canvas size, a font that loaded), so a paused lane asks for no frames.
let frame = 0
const tick = () => {
  frame = 0
  draw()
  if (props.state.playing) frame = requestAnimationFrame(tick)
}
const schedule = () => {
  if (!frame) frame = requestAnimationFrame(tick)
}
watch(scene, schedule)
// shortcut: a new devicePixelRatio at the same CSS size (a window moved to
// another screen) redraws only on the next change; watch it if that shows
const resized = new ResizeObserver(schedule)
onMounted(() => {
  readColours()
  schedule()
  resized.observe(canvas.value!)
  document.fonts.addEventListener('loadingdone', schedule)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  resized.disconnect()
  document.fonts.removeEventListener('loadingdone', schedule)
})
// the theme may change the colours
const scheme = matchMedia('(prefers-color-scheme: dark)')
// the lane is the paper colour in light, the card colour in dark
const dark = () => {
  const pinned = document.documentElement.dataset.theme
  return pinned ? pinned === 'dark' : scheme.matches
}
scheme.addEventListener('change', readColours)
const themeObserver = new MutationObserver(readColours)
themeObserver.observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme'],
})
onBeforeUnmount(() => {
  scheme.removeEventListener('change', readColours)
  themeObserver.disconnect()
})
watch(() => props.mode, readColours)
</script>

<template>
  <div
    class="flex h-full flex-col"
    data-testid="falling-notes"
    :data-faded="faded.rh ? 'rh' : faded.lh ? 'lh' : undefined"
  >
    <div class="relative min-h-0 flex-1">
      <canvas
        ref="canvas"
        class="block h-full w-full"
        role="img"
        :aria-label="`Falling notes, ${range.from} to ${range.to}`"
      />
      <span
        v-if="loop && loopEndY !== undefined && loopEndY > 0"
        class="absolute right-3 flex h-6 -translate-y-1/2 items-center gap-1.5 rounded-sm border border-hair bg-card px-2 text-label font-bold text-accent shadow-rest"
        :style="{ top: `${loopEndY}px` }"
      >
        <Icon name="repeat" :size="12" />
        Loop {{ loop.label }} · back to {{ loop.startLabel }}
      </span>
      <!-- at the top of the screen, under the top bar while that shows -->
      <div
        v-if="turnHint && range.octaves > (range.high - range.low) / 12"
        class="absolute inset-x-2 flex items-center gap-1 rounded-control border border-hair bg-card py-1 ps-3.5 pe-1 shadow-rest transition-[top] duration-200 ease-[cubic-bezier(.2,.8,.2,1)]"
        :style="{ top: lift ? `calc(${lift + 64}px + max(8px, env(safe-area-inset-top)) - env(safe-area-inset-top))` : '8px' }"
        data-testid="turn-hint"
      >
        <p class="min-w-0 flex-1 text-meta">
          <span class="block font-semibold text-ink"
            >This piece spans {{ range.octaves }} octaves</span
          >
          <span class="block text-ink-2">Turn your phone landscape to see every key</span>
        </p>
        <button
          type="button"
          class="grid size-11 shrink-0 place-items-center rounded-control text-ink-2"
          aria-label="Dismiss"
          @click="turnHint = false"
        >
          <Icon name="x" :size="16" />
        </button>
      </div>
      <p
        v-if="state.leadInMs > 0"
        class="absolute bottom-[68px] left-1/2 flex h-11 -translate-x-1/2 items-center gap-1.5 rounded-control border border-hair bg-card px-4 text-control font-semibold whitespace-nowrap text-ink shadow-raised"
        role="status"
        data-testid="lead-in"
      >
        Get ready ·
        <span
          v-tick="beatsLeft"
          class="inline-block text-accent tabular-nums"
          data-testid="lead-in-beats"
          >{{ beatsLeft }}</span
        >
      </p>
      <WaitPill
        v-else-if="state.waiting"
        :stop="state.waiting"
        class="absolute bottom-5 left-1/2 -translate-x-1/2"
      />
      <!-- the 2px hit line on the keyboard -->
      <div class="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />
    </div>
    <PianoKeyboard
      :from="range.from"
      :to="range.to"
      :keys="keys"
      :labels="mode !== 'phone' && 'octaves'"
      readonly
      :class="mode === 'phone' ? 'h-[92px]! shrink-0' : 'h-[118px]! shrink-0'"
    />
  </div>
</template>
