<script setup lang="ts">
// The hands tool (DESIGN.md, Hands tool), worded by what the learner does.
// Wait mode off: "Hear", Right = only the right hand sounds. Wait mode on:
// "You play", the app plays the other hand (or nothing, for Both) and a
// caption says so. The hand not chosen stays on the page, faded. Where the
// platform has MIDI, the Wait mode switch sits under a hairline; without a
// keyboard it stays on but paused. A piece whose hands can't be told apart has none to pick.
import { computed } from 'vue'
import {
  noHandsLine,
  type Hands,
  type Practice,
  type PracticeState,
} from '@piano-staff/core'
import { useWaitMode } from '@/shared/lib/wait-mode'
import { SegmentedControl } from '@/shared/ui/segmented'
import { Button } from '@/shared/ui/button'
import { Switch } from '@/shared/ui/switch'

const props = defineProps<{
  session: Practice
  state: PracticeState
  waitOffered?: boolean
  /** the browser refused MIDI access */
  midiRefused?: boolean
  /** the piece has a right and a left hand */
  hasHands: boolean
  staves: number
  /** the bottom sheet's larger type and switch */
  sheet?: boolean
}>()
const emit = defineEmits<{ done: [] }>()

const ITEMS = [
  { value: 'lh', label: 'Left' },
  { value: 'both', label: 'Both' },
  { value: 'rh', label: 'Right' },
]
const hands = computed({
  get: () => props.state.hands,
  set: (value: string) => props.session.setHands(value as Hands),
})
const wait = useWaitMode()
const caption = computed(() => {
  if (!props.hasHands) return noHandsLine(props.staves)
  if (!props.state.wait) return undefined
  const other = props.state.hands === 'rh' ? 'left' : 'right'
  if (props.state.hands === 'both')
    return 'The app waits for every note and stays silent'
  return props.state.appSound
    ? `The app plays the ${other} hand`
    : `App sound is off, so the ${other} hand stays silent`
})
</script>

<template>
  <div class="flex flex-col">
    <p
      :class="
        sheet ? 'text-[20px] leading-tight font-bold' : 'text-control font-bold'
      "
    >
      {{ state.wait ? 'You play' : 'Hear' }}
    </p>
    <SegmentedControl
      v-model="hands"
      :items="ITEMS"
      :disabled="!hasHands"
      :aria-label="state.wait ? 'You play' : 'Hear'"
      class="mt-3 self-start"
    />
    <p
      v-if="caption"
      :class="['mt-2 text-ink-2', sheet ? 'text-body' : 'text-meta']"
      data-testid="hands-caption"
    >
      {{ caption }}
    </p>
    <div
      v-if="waitOffered"
      class="mt-3.5 flex items-center justify-between gap-3 border-t border-hair pt-3"
    >
      <div class="min-w-0">
        <p
          :class="[
            'font-semibold text-ink',
            sheet ? 'text-body' : 'text-control',
          ]"
        >
          Wait mode
        </p>
        <p :class="['text-ink-2', sheet ? 'text-body' : 'text-meta']">
          {{
            state.wait && state.waitPaused
              ? midiRefused
                ? 'Paused: MIDI access is turned off. The cog at the top says how to allow it'
                : 'Paused: no MIDI keyboard connected'
              : 'Stops at each note until you play it'
          }}
        </p>
      </div>
      <Switch
        v-model="wait"
        :compact="!sheet"
        aria-label="Wait mode"
        data-testid="wait-mode"
      />
    </div>
    <Button
      v-if="sheet"
      kind="ghost"
      size="touch"
      label="Done"
      class="mt-4 self-end"
      @press="emit('done')"
    />
  </div>
</template>
