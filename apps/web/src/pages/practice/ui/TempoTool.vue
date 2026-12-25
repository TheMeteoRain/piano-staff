<script setup lang="ts">
// The tempo tool: the practice tempo in the score's beats a minute (large),
// what share of the written tempo that is, and a slider from half speed to
// the written tempo with − and + steps of 5%. A score without beats shows
// the share alone. The number ticks to a new tempo.
import { computed } from 'vue'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'
import {
  TEMPO_MAX,
  TEMPO_MIN,
  TEMPO_STEP,
  type MarkedBeat,
  type Practice,
  type PracticeState,
} from '@piano-staff/core'
import { BeatUnit } from '@/shared/ui/beat-unit'
import { Icon } from '@/shared/ui/icon'
import { vTick } from './tick'

const props = defineProps<{
  session: Practice
  state: PracticeState
  /** the written tempo here, in the score's beat unit */
  marked?: MarkedBeat
}>()

const percent = computed(() => Math.round(props.state.tempo * 100))
const slider = computed({
  get: () => [percent.value],
  set: ([v]) => props.session.setTempo(v! / 100),
})
const step = (direction: 1 | -1) =>
  props.session.setTempo(props.state.tempo + direction * TEMPO_STEP)
</script>

<template>
  <div class="flex flex-col">
    <div class="flex items-baseline justify-between">
      <p class="text-control font-bold">Tempo</p>
      <p v-if="marked" class="text-label font-normal text-ink-2">
        <BeatUnit :quarters="marked.quarters" /> per minute
      </p>
    </div>
    <div class="mt-2 flex items-center gap-3">
      <output
        v-tick="percent"
        class="text-[36px] leading-none font-bold tracking-[-0.03em]"
        data-testid="tempo-value"
        >{{
          marked ? Math.round(marked.bpm * state.tempo) : `${percent}%`
        }}</output
      >
      <p v-if="marked" class="text-meta text-ink-2">
        <span class="font-semibold text-ink"
          >{{ percent }}% of <BeatUnit :quarters="marked.quarters" /> =
          {{ Math.round(marked.bpm) }}</span
        ><br />marked tempo
      </p>
    </div>
    <div class="mt-4 flex items-center gap-2">
      <button
        type="button"
        aria-label="Slower"
        :disabled="state.tempo <= TEMPO_MIN"
        class="grid size-8 place-items-center rounded-control text-ink disabled:opacity-40 enabled:pointer-fine:hover:bg-accent-soft pointer-coarse:size-11"
        @click="step(-1)"
      >
        <Icon name="minus" :size="16" />
      </button>
      <div class="flex-1">
        <SliderRoot
          v-model="slider"
          :min="TEMPO_MIN * 100"
          :max="TEMPO_MAX * 100"
          :step="TEMPO_STEP * 100"
          class="relative flex h-6 touch-none items-center select-none"
        >
          <SliderTrack class="relative h-1 flex-1 rounded-full bg-track">
            <SliderRange class="absolute h-full rounded-full bg-accent" />
          </SliderTrack>
          <SliderThumb
            aria-label="Tempo"
            class="block size-[18px] rounded-full border border-hair bg-card shadow-rest"
          />
        </SliderRoot>
        <div class="mt-1 flex justify-between text-tab text-ink-2">
          <span>{{ TEMPO_MIN * 100 }}%</span>
          <span>{{ ((TEMPO_MIN + TEMPO_MAX) / 2) * 100 }}%</span>
          <span>{{ TEMPO_MAX * 100 }}%</span>
        </div>
      </div>
      <button
        type="button"
        aria-label="Faster"
        :disabled="state.tempo >= TEMPO_MAX"
        class="grid size-8 place-items-center rounded-control text-ink disabled:opacity-40 enabled:pointer-fine:hover:bg-accent-soft pointer-coarse:size-11"
        @click="step(1)"
      >
        <Icon name="plus" :size="16" />
      </button>
    </div>
  </div>
</template>
