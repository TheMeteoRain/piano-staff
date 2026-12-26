<script setup lang="ts">
// The loop tool: which measures loop, set with steppers or from the playhead,
// a switch that starts and stops the loop, and one for an empty measure
// before every round. While the loop is off the
// steppers choose the measures it will use. On the phone the sheet ends with
// the transport, so the learner can play the loop without closing it.
import { computed, ref, watch } from 'vue'
import {
  barAt,
  loopLabel,
  type LoopBars,
  type Practice,
  type PracticeState,
} from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import { usePreference } from '@/shared/lib/preferences'
import { Stepper } from '@/shared/ui/stepper'
import { Switch } from '@/shared/ui/switch'

const props = defineProps<{
  session: Practice
  state: PracticeState
  /** the bars the loop takes when it is switched on */
  draft: LoopBars
  bpm?: number
  sheet?: boolean
}>()
const emit = defineEmits<{ draft: [bars: LoopBars]; done: [] }>()

const measures = computed(() => props.session.score.measures)
const bars = computed(() => props.state.loop ?? props.draft)
const label = (index: number) => measures.value[index - 1]?.label ?? ''
const count = computed(() => bars.value.to - bars.value.from + 1)

const from = ref(bars.value.from)
const to = ref(bars.value.to)
watch(bars, (b) => {
  from.value = b.from
  to.value = b.to
})

function set(next: LoopBars) {
  emit('draft', next)
  if (props.state.loop) props.session.setLoop(next)
}
watch(from, (v) => v !== bars.value.from && set({ from: v, to: to.value }))
watch(to, (v) => v !== bars.value.to && set({ from: from.value, to: v }))

const playheadBar = () => barAt(measures.value, props.state.positionMs).index
const on = computed({
  get: () => props.state.loop !== null,
  set: (value) => props.session.setLoop(value ? bars.value : null),
})

const leadIn = usePreference('loopLeadIn')
</script>

<template>
  <div class="flex flex-col">
    <div class="flex items-center gap-2.5 pb-2.5">
      <div class="min-w-0 flex-1">
        <p class="text-meta text-ink-2">
          {{ count }} {{ count === 1 ? 'measure' : 'measures' }}
        </p>
        <p
          :class="
            sheet
              ? 'text-[20px] leading-[1.2] font-bold tracking-[-0.015em]'
              : 'text-title font-bold'
          "
        >
          {{
            count === 1
              ? `Measure ${label(bars.from)}`
              : `Measures ${loopLabel(session.score, bars)}`
          }}
        </p>
      </div>
      <label class="flex items-center gap-2.5 text-meta text-ink-2">
        {{ on ? 'On' : 'Off' }}
        <Switch v-model="on" :compact="!sheet" aria-label="Loop these measures" />
      </label>
    </div>
    <div
      v-for="row in [
        { name: 'Start measure', min: 1, max: to, key: 'from' },
        {
          name: 'End measure',
          min: from,
          max: measures.length,
          key: 'to',
        },
      ] as const"
      :key="row.key"
      :class="[
        'flex items-center gap-3 border-t border-hair py-2',
        !sheet && 'pointer-coarse:gap-2.5',
      ]"
    >
      <!-- one width for both labels, so the steppers line up -->
      <span
        :class="[
          'shrink-0 text-ink-2 whitespace-nowrap',
          sheet ? 'w-[100px] text-body' : 'w-8 text-meta',
        ]"
        >{{ sheet ? row.name : row.name.split(' ')[0] }}</span
      >
      <Stepper
        v-if="row.key === 'from'"
        v-model="from"
        :min="row.min"
        :max="row.max"
        :format="label"
        :aria-label="row.name"
      />
      <Stepper
        v-else
        v-model="to"
        :min="row.min"
        :max="row.max"
        :format="label"
        :aria-label="row.name"
      />
      <button
        type="button"
        :aria-label="`Set the ${row.name.toLowerCase()} at the playhead`"
        class="ml-auto rounded-control px-1 text-control font-semibold whitespace-nowrap text-accent pointer-coarse:h-11 pointer-fine:hover:underline"
        @click="
          row.key === 'from'
            ? (from = Math.min(playheadBar(), to))
            : (to = Math.max(playheadBar(), from))
        "
      >
        At playhead
      </button>
    </div>
    <div
      :class="[
        'flex items-center justify-between gap-3 border-t border-hair pt-3',
        sheet && 'pb-3',
      ]"
    >
      <div class="min-w-0">
        <p
          :class="[
            'font-semibold text-ink',
            sheet ? 'text-body' : 'text-control',
          ]"
        >
          Empty measure first
        </p>
        <p :class="['text-ink-2', sheet ? 'text-body' : 'text-meta']">
          Time to get ready before each round
        </p>
      </div>
      <Switch
        v-model="leadIn"
        :compact="!sheet"
        aria-label="Empty measure first"
      />
    </div>
    <div v-if="sheet" class="flex items-center gap-3 border-t border-hair pt-3">
      <Button
        kind="play"
        size="lg"
        :playing="state.playing"
        :label="state.playing ? 'Pause' : 'Play'"
        class="size-12"
        @press="session.toggle()"
      />
      <div class="min-w-0 flex-1">
        <p class="text-body font-semibold">
          {{
            state.playing
              ? state.loop
                ? 'Playing the loop'
                : 'Playing'
              : 'Paused'
          }}
        </p>
        <p class="text-meta text-ink-2">
          Measure {{ session.bar().label
          }}<template v-if="bpm"> · {{ bpm }} bpm</template>
        </p>
      </div>
      <Button kind="ghost" size="touch" label="Done" @press="emit('done')" />
    </div>
  </div>
</template>
