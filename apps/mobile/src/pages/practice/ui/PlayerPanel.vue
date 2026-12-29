<script setup lang="ts">
// The phone player bar (DESIGN.md, Player Bar and Tools): the timeline,
// transport with the 64pt round play button, then a 5-up grid of tool
// tiles (value over label) ending in the app sound toggle. Loop, Tempo and
// Hands and Metronome open their sheet; the sound
// tile mutes everything the app plays from the piece. An active tool takes
// the indigo wash.
import { computed } from 'nativescript-vue'
import {
  metronomeChoices,
  loopLabel,
  type LoadedScore,
  type MarkedBeat,
  type Practice,
  type PracticeState,
} from '@piano-staff/core'
import { usePressed } from '@/shared/lib/pressed'
import { Button } from '@/shared/ui/button'
import { Icon, type IconName } from '@/shared/ui/icon'
import PracticeTimeline from './PracticeTimeline.vue'

export type Tool = 'loop' | 'tempo' | 'hands' | 'metronome'

const props = defineProps<{
  session: Practice
  state: PracticeState
  score: LoadedScore
  audioReady: boolean
  /** the written tempo at the playhead, in the score's beat unit */
  marked?: MarkedBeat
}>()
const emit = defineEmits<{ open: [tool: Tool] }>()
/** the playhead is held on the timeline */
const held = defineModel<boolean>('held', { required: true })
function hold(on: boolean) {
  held.value = on
  if (on) props.session.scrubStart()
  else props.session.scrubEnd()
}

const hasHands = computed(
  () => props.score.parts.includes('rh') && props.score.parts.includes('lh'),
)
const HEAR = { both: 'RH + LH', rh: 'RH only', lh: 'LH only' }
const YOU = { both: 'You: both', rh: 'You: RH', lh: 'You: LH' }
const tiles = computed(() => {
  const { loop, hands, wait, waitPaused, tempo, metronome } = props.state
  return [
    {
      id: 'loop',
      icon: 'repeat',
      label: 'Loop',
      value: loop ? loopLabel(props.score.playback, loop) : 'Off',
      active: loop !== null,
    },
    {
      id: 'tempo',
      icon: 'gauge',
      label: 'Tempo',
      value: props.marked
        ? String(Math.round(props.marked.bpm * tempo))
        : `${Math.round(tempo * 100)}%`,
      active: false,
    },
    {
      id: 'hands',
      icon: 'hand',
      label: 'Hands',
      value: wait ? YOU[hands] : !hasHands.value ? 'Both' : HEAR[hands],
      // wait mode is a mode, like looping; paused, it loses the wash
      active: wait ? !waitPaused : hands !== 'both',
    },
    {
      id: 'metronome',
      icon: 'metronome',
      label: 'Metronome',
      value: metronomeChoices(props.marked).find((c) => c.value === metronome)!
        .label,
      active: false,
    },
  ] as {
    id: Tool
    icon: IconName
    label: string
    value: string
    active: boolean
  }[]
})

// one pressed state per tile, the sound tile last
const pressed = [0, 1, 2, 3, 4].map(() => usePressed())
</script>

<template>
  <StackLayout class="player">
    <PracticeTimeline
      :score="score.playback"
      :state="state"
      @seek-bar="session.seekBar"
      @grab="hold(true)"
      @release="hold(false)"
    />
    <GridLayout columns="*, auto, auto, auto, *" class="player-transport">
      <Button
        col="1"
        kind="icon-plain"
        size="lg"
        icon="skip-back"
        label="Previous measure"
        @press="session.previous()"
      />
      <Button
        col="2"
        kind="play"
        size="lg"
        :playing="state.playing"
        :loading="!audioReady"
        :label="state.playing ? 'Pause' : 'Play'"
        class="player-play"
        @press="session.toggle()"
      />
      <Button
        col="3"
        kind="icon-plain"
        size="lg"
        icon="skip-forward"
        label="Next measure"
        @press="session.next()"
      />
    </GridLayout>
    <GridLayout columns="*, *, *, *, *" class="player-tools">
      <GridLayout
        v-for="(tile, i) in tiles"
        :key="tile.id"
        :col="i"
        :class="[
          'tool-tile',
          {
            'tool-tile-active': tile.active,
            'tool-tile-pressed': pressed[i]!.pressed.value,
          },
        ]"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`${tile.label}, ${tile.value}`"
        @tap="emit('open', tile.id)"
        @touch="pressed[i]!.onTouch"
      >
        <StackLayout class="tool-tile-body">
          <Icon :name="tile.icon" :size="16" class="tool-tile-glyph" />
          <Label :text="tile.value" class="tool-tile-value" />
          <Label :text="tile.label" class="tool-tile-label" />
        </StackLayout>
      </GridLayout>
      <GridLayout
        col="4"
        :class="[
          'tool-tile',
          'tool-tile-last',
          { 'tool-tile-pressed': pressed[4]!.pressed.value },
        ]"
        accessible="true"
        accessibilityRole="button"
        accessibilityLabel="App sound"
        :accessibilityValue="state.appSound ? 'On' : 'Off'"
        @tap="session.setAppSound(!state.appSound)"
        @touch="pressed[4]!.onTouch"
      >
        <Icon
          :name="state.appSound ? 'volume-2' : 'volume-x'"
          :size="20"
          class="tool-tile-glyph tool-tile-sound"
        />
      </GridLayout>
    </GridLayout>
  </StackLayout>
</template>

<style>
.player {
  padding: 12;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.player-transport {
  margin-top: 6;
}
.player-play {
  margin: 0 28;
}
.player-tools {
  margin-top: 10;
}
.tool-tile {
  height: 64;
  margin-right: 6;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
}
.tool-tile-last {
  margin-right: 0;
}
.tool-tile-active {
  border-color: transparent;
  background-color: var(--accent-soft-solid);
}
.tool-tile-pressed {
  background-color: var(--accent-soft);
}
.tool-tile-body {
  vertical-align: center;
}
.tool-tile-glyph {
  horizontal-align: center;
  color: var(--ink);
}
.tool-tile-sound {
  vertical-align: center;
}
.tool-tile-value {
  margin-top: 2;
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--ink);
  text-align: center;
}
.tool-tile-label {
  font-size: 11;
  color: var(--ink-2);
  text-align: center;
}
.tool-tile-active .tool-tile-glyph,
.tool-tile-active .tool-tile-value,
.tool-tile-active .tool-tile-label {
  color: var(--accent);
}
</style>
