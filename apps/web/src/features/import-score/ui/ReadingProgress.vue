<script setup lang="ts">
// Transcribing photos, step by step: an overall 6px track at the reader's
// real share, under it the stage and share ("Writing the notes · 62%")
// with the time left at its trailing end, then the default slot (the
// tabs). With `steps` (the Progress tab): Maestro at work (the pile of
// pages) beside the step rail, Finding the music to Ready (done: wash dot
// with a check and its result; current: solid accent dot with a pulse ring,
// bold label, accent meta, "Line 5 of 10 · 2 measures so far"; waiting:
// hollow dot). Every count comes from what the reader reported, and the
// texts never wait for the illustration. The current step is announced
// politely.
import { computed } from 'vue'
import { placeLabel, readingView, type ReadingProgress, type ReadSource } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import { ProgressTrack } from '@/shared/ui/progress-track'
import type { Photo } from '../model/photos'
import MaestroAtWork from './MaestroAtWork.vue'

const props = defineProps<{
  progress: ReadingProgress
  /** the photos and pages sent to the reader */
  photos: Photo[]
  source: ReadSource
  /** the photo view and step rail; false shows only the stage line */
  steps?: boolean
  /** the phone sheet: the rail under the photo view, not beside it */
  sheet: boolean
  /** "About 35 s left", once there is a pace to tell it from */
  timeLeft?: string
  /** opened as the reading started (Maestro at work plays it all) */
  fresh?: boolean
}>()

const view = computed(() => readingView(props.progress, props.source))
const ready = computed(() => props.progress.step === 'ready')
const stage = computed(() => view.value.stage)
const STEPS = computed(() => view.value.steps)
const now = computed(() => (ready.value ? 2 : STEPS.value.findIndex((s) => s.state === 'now')))
const meta = (i: number) => STEPS.value[i]!.meta
</script>

<template>
  <div>
    <ProgressTrack label="Transcribing" :value="progress.share" />
    <p class="mt-2 flex flex-wrap justify-between gap-x-3 text-meta">
      <span class="font-semibold text-ink" data-testid="stage">{{ stage }}</span>
      <span v-if="timeLeft && !ready" class="text-ink-2" data-testid="time-left">{{ timeLeft }}</span>
    </p>
    <slot />

    <div
      v-if="steps !== false"
      :class="['mt-[18px]', sheet ? 'flex flex-col gap-6' : 'grid grid-cols-1 gap-7 @min-[640px]/dialog:grid-cols-[440px_1fr]']"
    >
      <MaestroAtWork :progress="progress" :photos="photos.length" :fresh="fresh" />
      <ol aria-label="Steps">
        <li
          v-for="(item, i) in STEPS"
          :key="item.step"
          :aria-current="i === now && !ready ? 'step' : undefined"
          :class="['flex gap-3 last:min-h-0', sheet ? 'min-h-12' : 'min-h-[68px]']"
        >
          <span class="flex w-[22px] shrink-0 flex-col items-center">
            <span
              :class="[
                'grid size-[22px] shrink-0 place-items-center rounded-full',
                i < now || ready
                  ? 'bg-accent-soft text-accent'
                  : i === now
                    ? 'relative bg-accent'
                    : 'border border-hair-strong bg-card',
              ]"
            >
              <span
                v-if="i === now && !ready"
                class="absolute -inset-1.5 rounded-full border-2 border-accent/32 animate-wait-pulse"
                data-testid="step-pulse"
              />
              <Icon v-if="i < now || ready" name="check" :size="14" :stroke-width="2.4" />
              <span v-else-if="i === now" class="relative size-2 rounded-full bg-on-accent" />
            </span>
            <span
              v-if="i < STEPS.length - 1"
              :class="['w-0.5 flex-1', i < now ? 'bg-accent' : 'bg-track']"
            />
          </span>
          <span class="min-w-0 flex-1 pb-1">
            <span
              :class="[
                'block text-body leading-[1.3]',
                i === now && !ready ? 'font-bold text-ink' : i < now || ready ? 'font-semibold text-ink' : 'font-semibold text-ink-2',
              ]"
              >{{ item.label }}<span v-if="i < now || ready" class="sr-only">, done</span></span
            >
            <span
              v-if="meta(i)"
              :class="[
                'mt-[3px] block text-meta',
                i === now && !ready ? 'font-semibold text-accent' : 'text-ink-2',
              ]"
              >{{ meta(i) }}</span
            >
          </span>
        </li>
      </ol>
    </div>
    <p class="sr-only" aria-live="polite">
      {{ ready ? 'Ready' : STEPS[now]?.label }}{{ !ready && progress.photo ? `, ${placeLabel(source, progress.photo)}` : '' }}
    </p>
  </div>
</template>
