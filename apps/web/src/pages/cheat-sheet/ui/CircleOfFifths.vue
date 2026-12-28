<script setup lang="ts">
// The circle of fifths sheet: the circle, and beside it (below on a phone
// held upright; sideways the circle takes the height there is) the
// selected key: its name and relative key, its key signature, the chord's
// notes and the piano F3–B4 with the chord lit. Under that the walk row:
// Play majors / Play minors step around a ring, one chord every few seconds,
// in either direction. Pressing a slice selects it and plays its triad,
// voiced around middle C; with Sound off everything moves, silently. C major
// is selected on opening, silently. Stopping, leaving the page or changing
// the Sound setting ends the walk.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CIRCLE,
  KEY_SIGNATURES,
  grandStaffKeyMei,
  type Quality,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import { Button } from '@/shared/ui/button'
import { Panel } from '@/shared/ui/panel'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import { Stepper } from '@/shared/ui/stepper'
import FifthsCircle from './FifthsCircle.vue'

const { noteSound } = useAdapters()
const sounds = usePreference('noteSounds')
onMounted(() => {
  if (sounds.value)
    noteSound.load().catch((error) => {
      // the circle and the piano still show the chord without the sound
      console.warn('Could not load the piano', error)
    })
})

const index = ref(0)
const quality = ref<Quality>('major')
const selected = computed(() => CIRCLE[quality.value][index.value]!)
const signature = computed(
  () => KEY_SIGNATURES.find((k) => k.key.id === selected.value.key.id)!,
)
const lit = computed(() =>
  Object.fromEntries(selected.value.pianoKeys.map((k) => [k, 'lit-right' as const])),
)

function play() {
  if (sounds.value) noteSound.play(selected.value.pitches)
}
function select(i: number, q: Quality) {
  index.value = i
  quality.value = q
}
function pick(i: number, q: Quality) {
  select(i, q)
  play()
}

// the walk: one key of a ring every `seconds`, clockwise (1) or not (-1)
const walking = ref<Quality>()
const direction = ref<1 | -1>(1)
const seconds = ref(2)
let timer: ReturnType<typeof setInterval> | undefined

function stop() {
  walking.value = undefined
  clearInterval(timer)
  timer = undefined
}
function restart() {
  clearInterval(timer)
  timer = setInterval(() => {
    pick((index.value + direction.value + 12) % 12, walking.value!)
  }, seconds.value * 1000)
}
function walk(q: Quality) {
  if (walking.value === q) return stop()
  walking.value = q
  pick(index.value, q)
  restart()
}
watch(seconds, () => {
  if (walking.value) restart()
})
watch(sounds, stop)
onBeforeUnmount(stop)
</script>

<template>
  <div
    class="flex flex-col gap-4 @rail/shell:flex-row @rail/shell:items-start @rail/shell:gap-6 low:flex-row low:items-start low:gap-5"
  >
    <FifthsCircle
      :index="index"
      :quality="quality"
      class="mx-auto w-80 shrink-0 @rail/shell:mx-0 @rail/shell:w-[330px] @sidebar/shell:w-[400px] low:sticky low:top-0 low:mx-0 low:w-[calc(100dvh-88px-var(--tab-bar))]!"
      @pick="pick"
      @move="select"
      @play="play"
    />

    <div class="flex min-w-0 flex-1 flex-col gap-4 low:gap-3">
      <Panel class="px-[18px]" data-testid="selected-key">
        <div class="low:flex low:items-baseline low:gap-3">
          <h2 class="text-headline">{{ selected.name }}</h2>
          <p class="mt-1.5 text-control font-normal text-ink-2 low:mt-0">
            {{ selected.relative }}
          </p>
        </div>
        <div class="mt-3.5 flex items-center gap-3.5 low:mt-2.5">
          <StaffThumbnail
            class="paper h-20 w-[150px] shrink-0 [--staff-space:5px] @sidebar/shell:h-[88px] @sidebar/shell:w-[168px] low:h-16 low:[--staff-space:4px]"
            aria-hidden="true"
          >
            <DrillStaff
              :mei="grandStaffKeyMei(selected.key.id)"
              fit="box"
              class="h-full overflow-hidden px-1.5"
            />
          </StaffThumbnail>
          <p class="min-w-0">
            <span class="block text-meta text-ink-2">{{
              signature.accidentals
            }}</span>
            <span class="mt-0.5 block text-body/[21px] font-semibold">{{
              selected.notes.join(' · ')
            }}</span>
          </p>
        </div>
        <PianoKeyboard
          from="F3"
          to="B4"
          readonly
          inert
          :labels="false"
          :keys="lit"
          class="mt-4 h-24! border-t border-piano-key-edge @sidebar/shell:h-[110px]! low:mt-3! low:h-14!"
        />
      </Panel>

      <div class="flex flex-wrap items-center gap-2.5">
        <Button
          v-for="q in ['major', 'minor'] as const"
          :key="q"
          :kind="walking === q ? 'primary' : 'ghost'"
          :icon="walking === q ? 'square' : 'play'"
          :label="walking === q ? 'Stop' : q === 'major' ? 'Play majors' : 'Play minors'"
          class="pointer-coarse:h-11"
          @press="walk(q)"
        />
        <Button
          kind="icon"
          :icon="direction === 1 ? 'rotate-cw' : 'rotate-ccw'"
          :label="direction === 1 ? 'Clockwise' : 'Anticlockwise'"
          class="pointer-coarse:size-11"
          @press="direction = direction === 1 ? -1 : 1"
        />
        <Stepper
          v-model="seconds"
          :min="1"
          :max="10"
          :format="(n) => `${n} s a chord`"
          aria-label="Speed"
        />
      </div>
    </div>
  </div>
</template>
