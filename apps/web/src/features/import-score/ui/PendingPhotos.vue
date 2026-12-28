<script setup lang="ts">
// Photos being transcribed, where the just-imported panel goes at the top
// of the Library: a progress ring, "Transcribing 4 photos" and the current
// step with the reader's real share ("Writing the notes · photo 2 of 4 ·
// 42%"); the card reopens the progress view. Done, it becomes "Ready" with
// an Open score button, which opens the score (Compare, for one imported
// again); it stays across restarts
// until opened. Nothing pops up when it changes.
// A reading picked up after a restart reads "Picking up where it left off ·
// line 5 of 10" (phone: "Picking up · …") with its ring at the kept share
// until it finds its place. A kept reading that can't carry on says why:
// its photos were cleared (Remove, Choose photos) or nobody is signed in
// (Remove, Sign in).
import { computed } from 'vue'
import { countLabel, placeLabel, STEP_LABELS, waitingLabel } from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { ProgressRing } from '@/shared/ui/progress-ring'
import { useImportedAgain, usePhotoJob, useSent, useWaitingReading } from '../model/photos'

const emit = defineEmits<{
  open: []
  /** Choose photos: the photos it kept were cleared */
  choose: []
  /** Sign in: it waits for someone to */
  'sign-in': []
}>()
const job = usePhotoJob()
const sent = useSent()
const again = useImportedAgain()
const { waiting, remove, chooseAgain } = useWaitingReading()

const text = computed(() => {
  const j = job.value
  const source = sent.value?.source
  if (!j || !source) return undefined
  const what = countLabel(source)
  if (j.status === 'reading') {
    const { step, photo, line, seen } = j.progress
    const waits = waitingLabel(j.progress)
    if (waits) return { title: `Transcribing ${what}`, meta: waits }
    if (j.pickedUp?.loading) {
      const lines = seen?.flatMap((p) => p.lines).length ?? 0
      return {
        title: `Transcribing ${what}`,
        picking: line ? ` · line ${line} of ${lines}` : '',
        meta: '',
      }
    }
    const place = photo ? placeLabel(source, photo) : ''
    return {
      title: `Transcribing ${what}`,
      // its parts joined by " · ", so more can follow the place
      meta: [STEP_LABELS[step], ...(place ? [place.charAt(0).toLowerCase() + place.slice(1)] : [])].join(' · '),
    }
  }
  if (j.status === 'ready')
    return {
      title: 'Ready',
      meta: `${j.reading.lines.length} ${j.reading.lines.length === 1 ? 'line' : 'lines'} from ${what}`,
    }
  return {
    title:
      j.status === 'no-music'
        ? `No music found in ${what}`
        : `Couldn’t transcribe ${what}`,
    meta: 'Open to go back to your photos',
  }
})

const stopped = computed(() => {
  const w = waiting.value
  if (!w) return undefined
  const what = `Transcribing ${countLabel(w.source)}`
  return w.why === 'photos-gone'
    ? { title: `${what} stopped`, meta: 'The photos it kept were cleared from this device.' }
    : {
        title: `${what} is waiting for you to sign in`,
        meta: w.lines
          ? `Your photos and ${w.lines} ${w.lines === 1 ? 'line' : 'lines'} are kept.`
          : 'Your photos are kept.',
      }
})

function chooseNew() {
  chooseAgain()
  emit('choose')
}
</script>

<template>
  <section
    v-if="waiting && stopped"
    aria-label="Import from photos"
    class="flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-card border border-hair bg-card px-4 py-3.5 shadow-rest"
    data-testid="kept-reading"
  >
    <span
      :class="[
        'grid size-9 shrink-0 place-items-center rounded-control',
        waiting.why === 'photos-gone' ? 'bg-warn-soft text-warn' : 'bg-accent-soft text-accent',
      ]"
    >
      <Icon :name="waiting.why === 'photos-gone' ? 'image' : 'user-round'" :size="18" />
    </span>
    <span class="min-w-0 flex-1 basis-[200px]">
      <span class="block text-body leading-[1.3] font-bold text-ink">{{ stopped.title }}</span>
      <span class="block text-meta leading-[1.3] text-ink-2">{{ stopped.meta }}</span>
    </span>
    <span class="flex w-full gap-2.5 @rail/shell:w-auto">
      <Button
        kind="ghost"
        label="Remove"
        class="flex-1 pointer-coarse:h-11 @rail/shell:flex-none @sidebar/shell:h-9"
        @press="remove"
      />
      <Button
        v-if="waiting.why === 'photos-gone'"
        label="Choose photos"
        class="flex-1 pointer-coarse:h-11 @rail/shell:flex-none @sidebar/shell:h-9"
        @press="chooseNew"
      />
      <Button
        v-else
        label="Sign in"
        class="flex-1 pointer-coarse:h-11 @rail/shell:flex-none @sidebar/shell:h-9"
        @press="emit('sign-in')"
      />
    </span>
  </section>
  <section
    v-else-if="job && text"
    aria-label="Import from photos"
    :class="[
      'relative flex items-center gap-3.5 rounded-card border bg-card px-4 py-3.5 shadow-rest',
      job.status === 'ready' ? 'border-accent' : 'border-hair',
    ]"
  >
    <ProgressRing
      v-if="job.status === 'reading'"
      :value="job.progress.share"
      size="card"
    />
    <span
      v-else
      :class="[
        'grid size-9 shrink-0 place-items-center rounded-control',
        job.status === 'ready' ? 'bg-accent-soft text-accent' : 'bg-warn-soft text-warn',
      ]"
    >
      <Icon :name="job.status === 'ready' ? 'image' : 'triangle-alert'" :size="18" />
    </span>
    <span class="min-w-0 flex-1">
      <span
        :class="[
          'block text-body leading-[1.3] font-bold',
          job.status === 'ready' ? 'text-accent' : 'text-ink',
        ]"
        >{{ text.title }}</span
      >
      <span v-if="text.picking !== undefined" class="block text-meta leading-[1.3] text-ink-2" data-testid="picking-up"
        >Picking up<span class="hidden @rail/shell:inline"> where it left off</span>{{ text.picking }}</span
      >
      <span v-else class="block text-meta leading-[1.3] text-ink-2"
        >{{ text.meta
        }}<span v-if="job.status === 'reading'" class="whitespace-nowrap">
          · <span class="font-semibold text-ink"
            >{{ Math.round(job.progress.share * 100) }}%</span
          ></span
        ></span
      >
    </span>
    <Button
      v-if="job.status === 'ready'"
      :label="again ? 'Compare' : 'Open score'"
      class="pointer-coarse:h-11 @sidebar/shell:h-9"
      @press="emit('open')"
    />
    <template v-else>
      <Icon name="chevron-right" :size="16" class="text-ink-2" />
      <!-- the whole card opens the progress view -->
      <button
        type="button"
        class="absolute inset-0 rounded-card"
        :aria-label="
          text.picking !== undefined
            ? `${text.title}: Picking up where it left off${text.picking}`
            : `${text.title}: ${text.meta}${job.status === 'reading' ? ` · ${Math.round(job.progress.share * 100)}%` : ''}`
        "
        @click="emit('open')"
      />
    </template>
  </section>
</template>
