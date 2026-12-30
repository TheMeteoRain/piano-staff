<script setup lang="ts">
// The floating player bar (DESIGN.md, Player Bar and Tools). Desktop: one
// row of transport with the Sound button after Next, a 255px timeline, then
// the tools. Tablet: the timeline across the top, transport and tools under
// it, Sound last. Narrow (`phone`): timeline, transport with a round play button, then a 5-up
// grid of tool tiles. One tool opens at a time: a 300px popover above its
// button, or a bottom sheet on a phone (useOnPhone). Sound is an icon-only toggle (speaker or
// speaker-off) that mutes everything the app plays from the piece. The
// control a shortcut acts on (`pressed`) shows the press a click would.
import { computed } from 'vue'
import {
  metronomeChoices,
  loopLabel,
  type LoadedScore,
  type LoopBars,
  type MarkedBeat,
  type Practice,
  type PracticeState,
} from '@piano-staff/core'
import { useOnPhone } from '@/shared/lib/on-phone'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import PracticeTimeline from './PracticeTimeline.vue'
import ToolPanel from './ToolPanel.vue'
import ToolPopover from './ToolPopover.vue'

export type Tool = 'loop' | 'tempo' | 'hands' | 'metronome'
/** The controls the practice shortcuts act on. */
export type Control =
  'play' | 'sound' | 'previous' | 'next' | 'restart' | 'tempo' | 'loop'

const props = defineProps<{
  session: Practice
  state: PracticeState
  score: LoadedScore
  mode: 'phone' | 'tablet' | 'desktop'
  audioReady: boolean
  draft: LoopBars
  /** the written tempo at the playhead, in the score's beat unit */
  marked?: MarkedBeat
  /** the hands tool offers wait mode */
  waitOffered?: boolean
  /** the browser refused MIDI access */
  midiRefused?: boolean
  /** a loop being drawn on the music, which the Loop tool follows */
  drawing?: LoopBars | null
  /** the control whose shortcut is held down */
  pressed?: Control
}>()
const emit = defineEmits<{ draft: [bars: LoopBars] }>()
const open = defineModel<Tool | null>('open', { required: true })

const onPhone = useOnPhone()
const hasHands = computed(
  () => props.score.parts.includes('rh') && props.score.parts.includes('lh'),
)
const HEAR = { both: 'RH + LH', rh: 'RH only', lh: 'LH only' }
const YOU = { both: 'You: both', rh: 'You: RH', lh: 'You: LH' }
const tools = computed(() => {
  const loop = props.drawing === undefined ? props.state.loop : props.drawing
  const { hands, wait, waitPaused, tempo, metronome } = props.state
  return [
    {
      id: 'loop' as const,
      icon: 'repeat' as const,
      label: 'Loop',
      value: loop ? loopLabel(props.score.playback, loop) : 'Off',
      active: loop !== null,
      kbd: 'L',
    },
    {
      id: 'tempo' as const,
      icon: 'gauge' as const,
      label: 'Tempo',
      value: props.marked
        ? String(Math.round(props.marked.bpm * tempo))
        : `${Math.round(tempo * 100)}%`,
      active: false,
    },
    {
      id: 'hands' as const,
      icon: (props.mode === 'phone' ? 'hand' : 'columns-2') as
        'hand' | 'columns-2',
      label: 'Hands',
      value: wait ? YOU[hands] : !hasHands.value ? 'Both' : HEAR[hands],
      // wait mode is a mode, like looping; paused, it loses the wash
      active: wait ? !waitPaused : hands !== 'both',
    },
    {
      id: 'metronome' as const,
      icon: 'metronome' as const,
      label: 'Metronome',
      value: metronomeChoices(props.marked).find((c) => c.value === metronome)!
        .label,
      active: false,
    },
  ]
})
// what a control carries: its name for the shortcuts, and the press
const mark = (id: Control) => ({
  'data-control': id,
  'data-pressed': props.pressed === id || undefined,
})
// transport buttons dip a little while pressed; the colour is Button's own
const DIP =
  'enabled:active:scale-[.92] data-pressed:scale-[.92]'

function press(id: Tool) {
  open.value = open.value === id ? null : id
}

// what every tool panel takes
const panel = computed(() => ({
  session: props.session,
  state: props.state,
  draft: props.draft,
  marked: props.marked,
  waitOffered: props.waitOffered,
  midiRefused: props.midiRefused,
  hasHands: hasHands.value,
  staves: props.score.parts.length,
}))

const sound = computed(() => {
  const on = props.state.appSound
  return {
    label: 'App sound',
    icon: (on ? 'volume-2' : 'volume-x') as 'volume-2' | 'volume-x',
    'aria-pressed': on,
    'data-testid': 'tool-sound',
    ...mark('sound'),
    onPress: () => props.session.setAppSound(!on),
  }
})
const soundHint = computed(() =>
  props.state.appSound
    ? 'Turn off app sound · hear only your keyboard'
    : 'Turn on app sound',
)

const sheetOpen = computed({
  get: () => onPhone.value && open.value !== null,
  set: (value) => {
    if (!value) open.value = null
  },
})
</script>

<template>
  <div
    :class="[
      'rounded-card border border-hair bg-card shadow-raised',
      mode === 'desktop' && 'flex h-16 items-center gap-1 px-2.5',
      mode === 'tablet' && 'flex flex-col gap-1 px-3.5 pt-2.5 pb-2',
      mode === 'phone' && 'flex flex-col gap-2 px-3 pt-3 pb-3',
    ]"
    data-testid="player-bar"
  >
    <PracticeTimeline
      v-if="mode !== 'desktop'"
      :score="score.playback"
      :state="state"
      :dotted="mode === 'phone'"
      @seek-bar="session.seekBar"
      @grab="session.scrubStart()"
      @release="session.scrubEnd()"
    />
    <div
      :class="[
        'flex items-center',
        mode === 'phone' ? 'justify-center gap-8' : 'gap-1',
        mode === 'tablet' && 'w-full',
      ]"
    >
      <Button
        v-if="mode !== 'phone'"
        kind="icon-plain"
        icon="rotate-ccw"
        :label="state.loop ? 'Back to the loop start' : 'Back to the start'"
        v-bind="mark('restart')"
        :class="DIP"
        @press="session.restart()"
      />
      <Button
        kind="icon-plain"
        icon="skip-back"
        label="Previous measure"
        :size="mode === 'phone' ? 'lg' : 'md'"
        v-bind="mark('previous')"
        :class="DIP"
        @press="session.previous()"
      />
      <Button
        kind="play"
        :size="mode === 'phone' ? 'lg' : 'md'"
        :playing="state.playing"
        :loading="!audioReady"
        :label="
          !audioReady ? 'Loading piano sounds' : state.playing ? 'Pause' : 'Play'
        "
        :title="audioReady ? undefined : 'Loading piano sounds'"
        data-testid="play"
        v-bind="mark('play')"
        :class="DIP"
        @press="session.toggle()"
      />
      <Button
        kind="icon-plain"
        icon="skip-forward"
        label="Next measure"
        :size="mode === 'phone' ? 'lg' : 'md'"
        v-bind="mark('next')"
        :class="DIP"
        @press="session.next()"
      />
      <Button
        v-if="mode === 'desktop'"
        kind="icon-plain"
        v-bind="sound"
        :title="soundHint"
        :class="DIP"
      />
      <template v-if="mode === 'desktop'">
        <PracticeTimeline
          :score="score.playback"
          :state="state"
          class="mx-[22px] w-[255px]"
          @seek-bar="session.seekBar"
          @grab="session.scrubStart()"
          @release="session.scrubEnd()"
        />
        <span class="mx-3.5 h-8 w-px bg-hair" />
      </template>
      <div
        v-if="mode !== 'phone'"
        :class="['flex items-center gap-1', mode === 'tablet' && 'ml-auto']"
      >
        <ToolPopover
          v-for="tool in tools"
          :key="tool.id"
          :tool="tool"
          :open="open === tool.id"
          :pressed="pressed === tool.id"
          @press="press(tool.id)"
          @close="open = null"
        >
          <ToolPanel
            v-bind="panel"
            :tool="tool.id"
            @draft="emit('draft', $event)"
          />
        </ToolPopover>
        <Button
          v-if="mode === 'tablet'"
          kind="icon-plain"
          v-bind="sound"
          :title="soundHint"
          :class="DIP"
        />
      </div>
    </div>
    <div v-if="mode === 'phone'" class="grid grid-cols-5 gap-1.5">
      <ToolPopover
        v-for="tool in tools"
        :key="tool.id"
        tile
        :tool="tool"
        :open="open === tool.id && !onPhone"
        :pressed="pressed === tool.id"
        @press="press(tool.id)"
        @close="open = null"
      >
        <ToolPanel
          v-bind="panel"
          :tool="tool.id"
          @draft="emit('draft', $event)"
        />
      </ToolPopover>
      <button
        type="button"
        :aria-label="sound.label"
        :aria-pressed="sound['aria-pressed']"
        data-testid="tool-sound"
        v-bind="mark('sound')"
        class="grid h-16 place-items-center rounded-control border border-hair text-ink transition-[background-color,scale] duration-150 enabled:active:bg-accent-soft data-pressed:bg-accent-soft enabled:active:scale-[.96] data-pressed:scale-[.96]"
        @click="sound.onPress"
      >
        <Icon :name="sound.icon" :size="20" />
      </button>
    </div>
    <BottomSheet v-model:open="sheetOpen">
      <ToolPanel
        v-if="open"
        v-bind="panel"
        sheet
        :tool="open"
        @draft="emit('draft', $event)"
        @done="open = null"
      />
    </BottomSheet>
  </div>
</template>
