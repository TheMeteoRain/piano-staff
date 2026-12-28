<script setup lang="ts">
// Photos being transcribed, at the top of the Library, as on the web phone:
// a progress ring, "Transcribing 4 photos" and the current step with the
// reader's real share ("Transcribing notes · photo 2 of 4 · 42%"); the card
// reopens the reading. Done, it becomes "Ready" with an Open score button,
// which adds the score to the library (Compare, for one imported again); it stays across restarts until
// opened. Nothing pops up when it changes.
// A reading picked up after a restart reads "Picking up · line 5 of 10"
// with its ring at the kept share until it finds its place. A kept reading
// that can't carry on says why: its photos were cleared (Remove, Choose
// photos) or nobody is signed in (Remove, Sign in).
import { computed } from 'nativescript-vue'
import {
  countLabel,
  placeLabel,
  STEP_LABELS,
  waitingLabel,
} from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { ProgressRing } from '@/shared/ui/progress-ring'
import { again, usePhotoJob, useSent, useWaitingReading } from '../model/photos'

const emit = defineEmits<{
  open: []
  add: []
  /** Choose photos: the photos it kept were cleared */
  choose: []
  /** Sign in, which it waits for */
  signIn: []
}>()
const job = usePhotoJob()
const sent = useSent()
const { waiting, remove, chooseAgain } = useWaitingReading()

const text = computed(() => {
  const j = job.value
  const source = sent.value?.source
  if (!j || !source) return undefined
  const what = countLabel(source)
  if (j.status === 'reading') {
    const { step, photo, line, seen } = j.progress
    const percent = `${Math.round(j.progress.share * 100)}%`
    const waits = waitingLabel(j.progress)
    if (waits) return { title: `Transcribing ${what}`, meta: waits, percent }
    if (j.pickedUp?.loading) {
      const lines = seen?.flatMap((p) => p.lines).length ?? 0
      return {
        title: `Transcribing ${what}`,
        meta: `Picking up${line ? ` · line ${line} of ${lines}` : ''}`,
      }
    }
    const place = photo ? placeLabel(source, photo) : ''
    return {
      title: `Transcribing ${what}`,
      meta: [
        STEP_LABELS[step],
        ...(place ? [place.charAt(0).toLowerCase() + place.slice(1)] : []),
      ].join(' · '),
      percent,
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
    ? {
        title: `${what} stopped`,
        meta: 'The photos it kept were cleared from this device.',
      }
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
  <GridLayout
    v-if="waiting && stopped"
    columns="auto, *"
    rows="auto, auto"
    class="pending-photos"
    testID="kept-reading"
  >
    <GridLayout
      col="0"
      :class="[
        'pending-photos-tile',
        waiting.why === 'photos-gone'
          ? 'pending-photos-tile-warn'
          : 'pending-photos-tile-ready',
      ]"
    >
      <Icon
        :name="waiting.why === 'photos-gone' ? 'image' : 'user-round'"
        :size="18"
        class="pending-photos-glyph"
      />
    </GridLayout>
    <StackLayout col="1" class="pending-photos-text">
      <Label
        :text="stopped.title"
        textWrap="true"
        class="pending-photos-title"
      />
      <Label
        :text="stopped.meta"
        textWrap="true"
        class="pending-photos-meta"
      />
    </StackLayout>
    <GridLayout
      row="1"
      colSpan="2"
      columns="*, 10, *"
      class="pending-photos-actions"
    >
      <Button col="0" kind="ghost" label="Remove" @press="remove" />
      <Button
        v-if="waiting.why === 'photos-gone'"
        col="2"
        label="Choose photos"
        @press="chooseNew"
      />
      <Button
        v-else
        col="2"
        label="Sign in"
        @press="emit('signIn')"
      />
    </GridLayout>
  </GridLayout>
  <GridLayout
    v-else-if="job && text"
    columns="auto, *, auto"
    :class="[
      'pending-photos',
      { 'pending-photos-ready': job.status === 'ready' },
    ]"
    accessible="true"
    :accessibilityRole="job.status === 'ready' ? undefined : 'button'"
    :accessibilityLabel="`${text.title}: ${text.meta}${text.percent ? ` · ${text.percent}` : ''}`"
    @tap="job.status === 'ready' || emit('open')"
  >
    <ProgressRing
      v-if="job.status === 'reading'"
      col="0"
      :value="job.progress.share"
      size="card"
    />
    <GridLayout
      v-else
      col="0"
      :class="[
        'pending-photos-tile',
        job.status === 'ready'
          ? 'pending-photos-tile-ready'
          : 'pending-photos-tile-warn',
      ]"
    >
      <Icon
        :name="job.status === 'ready' ? 'image' : 'triangle-alert'"
        :size="18"
        class="pending-photos-glyph"
      />
    </GridLayout>
    <StackLayout col="1" class="pending-photos-text">
      <Label :text="text.title" class="pending-photos-title" />
      <Label textWrap="true" class="pending-photos-meta" testID="pending-meta">
        <FormattedString>
          <Span :text="text.meta" />
          <Span v-if="text.percent" :text="' · '" />
          <Span
            v-if="text.percent"
            :text="text.percent"
            class="pending-photos-percent"
          />
        </FormattedString>
      </Label>
    </StackLayout>
    <Button
      v-if="job.status === 'ready'"
      col="2"
      :label="again ? 'Compare' : 'Open score'"
      class="pending-photos-open"
      @press="emit('add')"
    />
    <Icon
      v-else
      col="2"
      name="chevron-right"
      :size="16"
      class="pending-photos-chevron"
    />
  </GridLayout>
</template>

<style>
.pending-photos {
  padding: 14 16;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.pending-photos-ready {
  border-color: var(--accent);
}
.pending-photos-tile {
  width: 36;
  height: 36;
  border-radius: 8;
  vertical-align: center;
}
.pending-photos-tile-ready {
  background-color: var(--accent-soft);
}
.pending-photos-tile-warn {
  background-color: var(--warn-soft);
}
.pending-photos-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.pending-photos-tile-warn .pending-photos-glyph {
  color: var(--warn);
}
.pending-photos-text {
  margin: 0 14;
  vertical-align: center;
}
.pending-photos-title {
  font-family: Figtree-Bold;
  font-size: 16;
  color: var(--ink);
}
.pending-photos-ready .pending-photos-title {
  color: var(--accent);
}
.pending-photos-meta {
  font-size: 13;
  color: var(--ink-2);
}
.pending-photos-percent {
  font-family: Figtree-SemiBold;
  color: var(--ink);
}
.pending-photos-actions {
  margin-top: 12;
}
.pending-photos-open {
  vertical-align: center;
}
.pending-photos-chevron {
  vertical-align: center;
  color: var(--ink-2);
}
</style>
