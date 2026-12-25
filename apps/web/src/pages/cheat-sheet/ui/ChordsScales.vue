<script setup lang="ts">
// The chords and scales sheet: what to see (Chord, Scale or Degrees), the
// name, a panel with a full-width Piano | Staff toggle and the view, and the
// controls (key, type, hand) beside the panel, or under it below desktop width.
// Pressing the view plays it: a chord as the block then its notes broken,
// a scale up its octave; silently with Sound off.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import {
  CHART_KEYS,
  chartStaffMei,
  chartView,
  degreeChords,
  type ChartHand,
  type ChartMode,
  type ChordType,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { useAdapters } from '@/shared/adapters'
import { Panel } from '@/shared/ui/panel'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { SegmentedControl } from '@/shared/ui/segmented'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'

const MODES = [
  { value: 'chord', label: 'Chord' },
  { value: 'scale', label: 'Scale' },
  { value: 'degrees', label: 'Degrees' },
]
const DISPLAYS = [
  { value: 'piano', label: 'Piano' },
  { value: 'staff', label: 'Staff' },
]
const CHORD_TYPES = [
  { value: 'major', label: 'Major' },
  { value: 'minor', label: 'Minor' },
  { value: 'seventh', label: '7th' },
  { value: 'augmented', label: 'Aug' },
  { value: 'diminished', label: 'Dim' },
]
const HANDS = [
  { value: 'left', label: 'Left' },
  { value: 'off', label: 'Off' },
  { value: 'right', label: 'Right' },
]
const QUALITY_FILL = {
  major: 'bg-accent-soft',
  minor: 'bg-track',
  diminished: 'bg-warn-soft',
}

const mode = ref<ChartMode>('chord')
const display = ref('piano')
const key = ref('0')
const type = ref<ChordType>('major')
const degree = ref('0')
const hand = ref<ChartHand>('right')

// Scale has only major and minor
watch(mode, (m) => {
  if (m === 'scale' && type.value !== 'minor') type.value = 'major'
})
const types = computed(() =>
  mode.value === 'scale' ? CHORD_TYPES.slice(0, 2) : CHORD_TYPES,
)

const view = computed(() =>
  chartView({
    mode: mode.value,
    pc: Number(key.value),
    type: type.value,
    degree: Number(degree.value),
    hand: hand.value,
  }),
)
const degrees = computed(() => degreeChords(Number(key.value)))
const lit = computed(() =>
  Object.fromEntries(
    view.value.keys.map((k) => [
      k,
      hand.value === 'left' && mode.value !== 'degrees'
        ? ('lit-left' as const)
        : ('lit-right' as const),
    ]),
  ),
)
const mei = computed(() =>
  chartStaffMei(view.value.notes, mode.value === 'scale'),
)
const spoken = (text: string) =>
  text
    .replace(/♯/g, ' sharp')
    .replace(/♭/g, ' flat')
    .replace(/°/g, ' diminished')

const { noteSound, preferences } = useAdapters()
const sounds = preferences.get('noteSounds')
onMounted(() => {
  if (sounds)
    noteSound.load().catch((error) => {
      // the sheet still shows everything without the piano
      console.warn('Could not load the piano', error)
    })
})

let timers: ReturnType<typeof setTimeout>[] = []
const stop = () => {
  timers.forEach(clearTimeout)
  timers = []
}
onBeforeUnmount(stop)

function play() {
  stop()
  if (!sounds) return
  const { pitches } = view.value
  const strikes =
    mode.value === 'scale'
      ? pitches.map((p) => [p])
      : [pitches, ...pitches.map((p) => [p])]
  // the block rings a little longer before the broken notes
  const at = (i: number) =>
    mode.value === 'scale' || i === 0 ? i * 300 : 400 + i * 300
  strikes.forEach((s, i) =>
    timers.push(setTimeout(() => noteSound.play(s), at(i))),
  )
}
</script>

<template>
  <div>
    <SegmentedControl v-model="mode" :items="MODES" aria-label="What to see" />

    <div
      class="mt-4 grid gap-4 @sidebar/shell:grid-cols-[minmax(0,560px)_316px] @sidebar/shell:items-start"
    >
      <!-- above the panel, so a long name grows only the heading -->
      <h2 class="min-w-0 text-[18px]/[23px] font-bold text-balance text-ink @rail/shell:text-headline">
        {{ view.name }}
      </h2>
      <Panel data-testid="chart-panel" class="flex min-w-0 flex-col gap-4 @sidebar/shell:col-start-1">
        <SegmentedControl
          v-model="display"
          :items="DISPLAYS"
          aria-label="Show on"
          fill
        />

        <RadioGroupRoot
          v-if="mode === 'degrees'"
          v-model="degree"
          orientation="horizontal"
          aria-label="Degree"
          class="grid grid-cols-7 gap-1.5"
        >
          <RadioGroupItem
            v-for="(d, i) in degrees"
            :key="d.roman"
            :value="String(i)"
            :aria-label="`${spoken(d.roman)}, ${spoken(d.name.replace(/m$/, ' minor'))}`"
            :class="[
              'flex min-w-0 flex-col items-center gap-0.5 rounded-control py-2 text-ink outline-offset-2 transition-shadow duration-150 data-[state=checked]:ring-2 data-[state=checked]:ring-accent pointer-coarse:min-h-11',
              QUALITY_FILL[d.quality],
            ]"
          >
            <span class="text-[15px]/5 font-extrabold">{{ d.roman }}</span>
            <span class="text-label font-normal text-ink-2">{{ d.name }}</span>
          </RadioGroupItem>
        </RadioGroupRoot>

        <div
          role="button"
          tabindex="0"
          :aria-label="`Play ${spoken(view.name)}`"
          data-testid="chart-view"
          class="cursor-pointer rounded-control outline-offset-2"
          @click="play"
          @keydown.enter.prevent="play"
          @keydown.space.prevent="play"
        >
          <div v-if="display === 'piano'" inert
            class="pointer-events-none h-[120px] border-t border-piano-key-edge @rail/shell:h-[150px]">
            <PianoKeyboard
              :key="view.range[0]"
              :from="view.range[0]"
              :to="view.range[1]"
              readonly
              :keys="lit"
              :fingers="view.fingers"
              :crossovers="view.crossovers"
            />
          </div>
          <StaffThumbnail
            v-else
            class="paper h-[120px] [--staff-space:11px] @rail/shell:h-[150px] @rail/shell:[--staff-space:14px]"
          >
            <!-- as wide as its staff, so the marks over it line up -->
            <DrillStaff
              :mei="mei"
              fit="box"
              role="img"
              :aria-label="view.notes.join(' ')"
              class="mx-auto h-full w-fit"
            >
              <template #default="{ positions }">
                <template v-if="mode !== 'scale'">
                  <span
                    v-for="[id, caption] in [
                      ['b0', 'block'],
                      ['n0', 'broken'],
                    ]"
                    :key="id"
                    aria-hidden="true"
                    class="absolute bottom-2 -translate-x-1/2 text-label font-normal text-ink-2"
                    :style="{ left: `${(positions[id!]?.x ?? 0) * 100}%` }"
                    >{{ caption }}</span
                  >
                </template>
                <template v-else>
                  <span
                    v-for="(n, i) in view.notes"
                    :key="n"
                    aria-hidden="true"
                    data-finger
                    class="absolute top-2 -translate-x-1/2 text-label font-semibold text-ink"
                    :style="{ left: `${(positions[`n${i}`]?.x ?? 0) * 100}%` }"
                    >{{ view.fingers[view.keys[i]!] }}</span
                  >
                </template>
              </template>
            </DrillStaff>
          </StaffThumbnail>
        </div>
      </Panel>

      <Panel
        class="grid content-start gap-4 @rail/shell:grid-cols-2 @sidebar/shell:col-start-2 @sidebar/shell:row-start-2 @rail/shell:gap-x-6 @sidebar/shell:grid-cols-1"
      >
        <section class="@rail/shell:row-span-2 @sidebar/shell:row-span-1">
          <h3 class="text-meta font-medium text-ink-2">Key</h3>
          <RadioGroupRoot
            v-model="key"
            aria-label="Key"
            class="mt-2 flex flex-col gap-2"
          >
            <div
              v-for="row in [CHART_KEYS.slice(0, 7), CHART_KEYS.slice(7)]"
              :key="row.length"
              class="grid gap-1"
              :style="{
                gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))`,
              }"
            >
              <RadioGroupItem
                v-for="k in row"
                :key="k.pc"
                :value="String(k.pc)"
                :aria-label="spoken(k.label).replace('/', ' or ')"
                class="h-9 rounded-control border border-hair bg-card px-0.5 text-control font-medium whitespace-nowrap text-ink transition-colors duration-150 pointer-coarse:h-11 data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=checked]:font-semibold data-[state=checked]:text-on-accent data-[state=unchecked]:pointer-fine:hover:border-hair-strong data-[state=unchecked]:pointer-fine:hover:bg-card-hover data-[state=unchecked]:active:bg-thumb"
              >
                {{ k.label }}
              </RadioGroupItem>
            </div>
          </RadioGroupRoot>
        </section>
        <section v-if="mode !== 'degrees'">
          <h3 class="text-meta font-medium text-ink-2">Type</h3>
          <SegmentedControl
            v-model="type"
            :items="types"
            :aria-label="mode === 'scale' ? 'Scale type' : 'Chord type'"
            class="mt-2"
          />
        </section>
        <section v-if="mode !== 'degrees'">
          <h3 class="text-meta font-medium text-ink-2">Hand</h3>
          <SegmentedControl
            v-model="hand"
            :items="HANDS"
            aria-label="Hand"
            class="mt-2"
          />
        </section>
      </Panel>
    </div>
  </div>
</template>
