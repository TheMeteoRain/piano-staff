<script setup lang="ts">
// The circle of fifths sheet, as on the web phone: the circle, then (beside
// it on a phone held sideways) the
// selected key (its name and relative key, its key signature, the chord's
// notes and the piano F3–B4 with the chord lit), then the walk row: Play
// majors / Play minors step around a ring, one chord every few seconds, in
// either direction. A tap on a slice selects it and plays its triad, voiced
// around middle C; with Note sounds off everything moves, silently. C major
// is selected on opening. Stopping, leaving the page or changing the Note
// sounds setting ends the walk.
import { computed, onBeforeUnmount, ref, watch } from 'nativescript-vue'
import { ScrollView, type EventData, type View } from '@nativescript/core'
import {
  CIRCLE,
  KEY_SIGNATURES,
  grandStaffKeyMei,
  type Quality,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { useLowScreen } from '@/shared/lib/low-screen'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { useNoteSound } from '@/shared/lib/note-sound'
import { Button } from '@/shared/ui/button'
import { Panel } from '@/shared/ui/panel'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import { Stepper } from '@/shared/ui/stepper'
import FifthsCircle from './FifthsCircle.vue'

const { paperClass } = useNotationPaper()
const low = useLowScreen()
// upright the web's size; sideways the height left between the bars
const room = ref(0)
const size = computed(() => (low.value ? Math.max(200, room.value) : 320))
function onLayout(e: EventData) {
  let view = (e.object as View).parent as View | undefined
  while (view && !(view instanceof ScrollView)) view = view.parent as View
  if (view) room.value = view.getActualSize().height - 16
}
const { sounds, play } = useNoteSound()
const index = ref(0)
const quality = ref<Quality>('major')
const selected = computed(() => CIRCLE[quality.value][index.value]!)
const signature = computed(() =>
  KEY_SIGNATURES.find((k) => k.key.id === selected.value.key.id)!,
)
const lit = computed(() =>
  Object.fromEntries(
    selected.value.pianoKeys.map((k) => [k, 'lit-right' as const]),
  ),
)
function pick(i: number, q: Quality) {
  index.value = i
  quality.value = q
  play(selected.value.pitches)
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
  <GridLayout
    :rows="low ? 'auto' : 'auto, auto'"
    :columns="low ? 'auto, *' : '*'"
    @layoutChanged="onLayout"
  >
    <FifthsCircle
      :index="index"
      :quality="quality"
      :width="size"
      :height="size"
      horizontalAlignment="center"
      verticalAlignment="top"
      @pick="pick"
    />

    <StackLayout
      :row="low ? 0 : 1"
      :col="low ? 1 : 0"
      :class="low && 'fifths-low'"
    >
      <Panel class="fifths-key" testID="selected-key">
        <StackLayout>
          <!-- sideways the name is beside the staff, over the notes -->
          <GridLayout rows="auto, auto" columns="150, *">
            <StackLayout
              :col="low ? 1 : 0"
              :colSpan="low ? 1 : 2"
              :orientation="low ? 'horizontal' : 'vertical'"
              :class="low && 'fifths-beside'"
            >
              <Label :text="selected.name" class="fifths-name" />
              <Label :text="selected.relative" class="fifths-relative" />
            </StackLayout>
            <StaffThumbnail
              :row="low ? 0 : 1"
              :rowSpan="low ? 2 : 1"
              :class="['fifths-staff', paperClass]"
            >
              <DrillStaff
                crop
                :mei="grandStaffKeyMei(selected.key.id)"
                class="fifths-music"
              />
            </StaffThumbnail>
            <StackLayout row="1" col="1" class="fifths-notes">
              <Label
                :text="signature.accidentals"
                textWrap="true"
                class="fifths-accidentals"
              />
              <Label :text="selected.notes.join(' · ')" class="fifths-chord" />
            </StackLayout>
          </GridLayout>
          <PianoKeyboard
            from="F3"
            to="B4"
            readonly
            :labels="false"
            :keys="lit"
            class="fifths-piano"
          />
        </StackLayout>
      </Panel>

      <StackLayout
        :orientation="low ? 'horizontal' : 'vertical'"
        class="fifths-walk"
      >
        <GridLayout columns="auto, auto">
          <Button
            v-for="(q, i) in ['major', 'minor'] as const"
            :key="q"
            :col="i"
            :kind="walking === q ? 'primary' : 'ghost'"
            :icon="walking === q ? 'square' : 'play'"
            :label="
              walking === q
                ? 'Stop'
                : q === 'major'
                  ? 'Play majors'
                  : 'Play minors'
            "
            class="fifths-walk-item"
            @press="walk(q)"
          />
        </GridLayout>
        <GridLayout columns="auto, auto">
          <Button
            col="0"
            kind="icon"
            :icon="direction === 1 ? 'rotate-cw' : 'rotate-ccw'"
            :label="direction === 1 ? 'Clockwise' : 'Anticlockwise'"
            class="fifths-walk-item"
            @press="direction = direction === 1 ? -1 : 1"
          />
          <Stepper
            col="1"
            v-model="seconds"
            :min="1"
            :max="10"
            :step="1"
            :format="(n: number) => `${n} s a chord`"
            accessibilityLabel="Speed"
            class="fifths-walk-item"
          />
        </GridLayout>
      </StackLayout>
    </StackLayout>
  </GridLayout>
</template>

<style>
.fifths-key {
  margin-top: 16;
  padding: 16 18;
}
.fifths-name {
  font-family: Figtree-Bold;
  font-size: 22;
  letter-spacing: -0.02;
  color: var(--ink);
}
.fifths-relative {
  margin-top: 6;
  font-size: 14;
  color: var(--ink-2);
}
.fifths-staff {
  margin-top: 14;
  height: 80;
}
.fifths-music {
  margin: 2 6;
}
.fifths-notes {
  margin: 14 0 0 14;
  vertical-align: center;
}
.fifths-accidentals {
  font-size: 13;
  color: var(--ink-2);
}
.fifths-chord {
  margin-top: 2;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.fifths-piano {
  margin-top: 16;
  height: 96;
  border-top-width: 1;
  border-color: var(--piano-key-edge);
}
.fifths-walk {
  margin-top: 16;
}
.fifths-low {
  margin-left: 20;
}
.fifths-low .fifths-key {
  margin-top: 0;
  padding: 10 16;
}
.fifths-low .fifths-relative {
  margin: 0 0 0 12;
  vertical-align: center;
}
.fifths-beside {
  margin-left: 14;
}
.fifths-low .fifths-staff {
  margin-top: 0;
  height: 68;
}
.fifths-low .fifths-notes {
  margin-top: 0;
}
.fifths-low .fifths-piano {
  margin-top: 10;
  height: 48;
}
.fifths-low .fifths-walk {
  margin-top: 10;
}
.fifths-walk-item {
  margin: 0 10 10 0;
}
</style>
