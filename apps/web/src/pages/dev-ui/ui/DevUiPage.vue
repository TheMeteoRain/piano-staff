<script setup lang="ts">
// Developer gallery of the shared UI kit: every component in its states, in
// the device's light or dark theme. Hover, pressed and focus are live (use a
// pointer, or Tab). The end-to-end tests drive the interactive controls here.
import { ref, useTemplateRef } from 'vue'
import { AnswerButton } from '@/shared/ui/answer-button'
import { Avatar } from '@/shared/ui/avatar'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Chip } from '@/shared/ui/chip'
import { Dialog } from '@/shared/ui/dialog'
import { EmptyState } from '@/shared/ui/empty-state'
import { GameTimer } from '@/shared/ui/game-timer'
import { GuideDialog, Tip } from '@/shared/ui/guide'
import { InlineNotice } from '@/shared/ui/inline-notice'
import { MistakePips } from '@/shared/ui/mistake-pips'
import { NeedsWorkTag } from '@/shared/ui/needs-work-tag'
import { Panel } from '@/shared/ui/panel'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { ProgressRing } from '@/shared/ui/progress-ring'
import { ProgressTrack } from '@/shared/ui/progress-track'
import { SearchField } from '@/shared/ui/search-field'
import { SegmentedControl } from '@/shared/ui/segmented'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import { StatusPill } from '@/shared/ui/status-pill'
import { Stepper } from '@/shared/ui/stepper'
import { Switch } from '@/shared/ui/switch'

const SIZES = ['sm', 'md', 'touch', 'lg'] as const

const chip = ref('all')
const paper = ref('white')
const theme = ref('system')
const layout = ref('page')
const view = ref('grid')
const search = ref('')
const searchFilled = ref('Debussy')
const switchOn = ref(true)
const switchOff = ref(false)
const compact = ref(true)
const seconds = ref(3)
const atMin = ref(1)
const atMax = ref(5)
const lastKey = ref('')
const dialogOpen = ref(false)
const sheetOpen = ref(false)
const guideOpen = ref(false)
const writeNotes = useTemplateRef<{ $el: HTMLElement }>('writeNotes')
const tipTarget = ref<HTMLElement>()
const writing = ref(false)

const formatSeconds = (n: number) => `${n} s`
// fixture noteheads for the thumbnail: x position and staff step (0 = bottom line)
const NOTES = [
  [70, 6],
  [92, 7],
  [130, 4],
  [152, 5],
  [174, 6],
  [212, 7],
  [234, 3],
  [272, 5],
  [294, 6],
]
</script>

<template>
  <div class="mx-auto flex max-w-[1036px] flex-col gap-10 pb-16">
    <header>
      <h1 class="text-display">UI kit</h1>
      <p class="mt-2 text-body text-ink-2">
        Every shared component in its states. Hover and press with a pointer;
        Tab shows the focus ring.
      </p>
    </header>

    <section class="flex flex-col gap-4" aria-labelledby="ui-button">
      <h2 id="ui-button" class="text-section">Button</h2>
      <div
        v-for="size in SIZES"
        :key="size"
        class="flex flex-wrap items-center gap-3"
      >
        <span class="w-12 text-meta text-ink-2">{{ size }}</span>
        <Button
          kind="primary"
          :size="size"
          icon="plus"
          label="Start practising"
        />
        <Button kind="ghost" :size="size" icon="play" label="Listen first" />
        <Button kind="icon" :size="size" icon="x" label="Close" />
        <Button kind="icon-plain" :size="size" icon="x" label="Close" />
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <span class="w-12 text-meta text-ink-2">off</span>
        <Button kind="primary" icon="plus" label="Start practising" disabled />
        <Button kind="ghost" icon="play" label="Listen first" disabled />
        <Button kind="icon" icon="x" label="Close" disabled />
        <Button kind="icon-plain" icon="x" label="Close" disabled />
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <span class="w-12 text-meta text-ink-2">busy</span>
        <Button kind="primary" icon="plus" label="Importing…" loading />
        <Button kind="ghost" icon="play" label="Listen first" loading />
        <Button kind="icon" icon="x" label="Close" loading />
        <Button kind="icon-plain" icon="x" label="Close" loading />
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <span class="w-12 text-meta text-ink-2">play</span>
        <Button kind="play" label="Play" />
        <Button kind="play" label="Pause" playing />
        <Button kind="play" label="Play" disabled />
        <Button kind="play" label="Play" loading />
        <Button kind="play" size="lg" label="Play" />
        <Button kind="play" size="lg" label="Pause" playing />
        <Button kind="play" size="lg" label="Play" loading />
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-chip">
      <h2 id="ui-chip" class="text-section">Chip</h2>
      <div class="flex flex-wrap items-center gap-2">
        <Chip
          label="All"
          :count="14"
          :selected="chip === 'all'"
          @click="chip = 'all'"
        />
        <Chip
          label="In progress"
          :count="6"
          :selected="chip === 'progress'"
          @click="chip = 'progress'"
        />
        <Chip
          label="Needs work"
          :count="3"
          :selected="chip === 'work'"
          @click="chip = 'work'"
        />
        <Chip label="Done" :count="0" disabled />
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-segmented">
      <h2 id="ui-segmented" class="text-section">Segmented control</h2>
      <div class="flex flex-wrap items-center gap-4">
        <SegmentedControl
          v-model="paper"
          aria-label="Music in dark mode"
          :items="[
            { value: 'white', label: 'White paper' },
            { value: 'match', label: 'Match theme' },
          ]"
        />
        <SegmentedControl
          v-model="theme"
          aria-label="Theme"
          :items="[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]"
        />
        <SegmentedControl
          v-model="layout"
          aria-label="Layout"
          :items="[
            { value: 'page', label: 'Page', icon: 'file-text' },
            { value: 'continuous', label: 'Continuous', icon: 'align-justify' },
          ]"
        />
        <SegmentedControl
          v-model="view"
          aria-label="View"
          icons-only
          :items="[
            { value: 'grid', label: 'Grid', icon: 'layout-grid' },
            { value: 'list', label: 'List', icon: 'list' },
          ]"
        />
        <SegmentedControl
          :model-value="'white'"
          aria-label="Music in dark mode (disabled)"
          disabled
          :items="[
            { value: 'white', label: 'White paper' },
            { value: 'match', label: 'Match theme' },
          ]"
        />
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-search">
      <h2 id="ui-search" class="text-section">Search field</h2>
      <div class="grid gap-3 @rail/shell:grid-cols-2">
        <SearchField
          v-model="search"
          placeholder="Search title, composer or key"
        />
        <SearchField
          v-model="searchFilled"
          placeholder="Search title, composer or key"
        />
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-switch">
      <h2 id="ui-switch" class="text-section">Switch and stepper</h2>
      <div class="flex flex-wrap items-center gap-6">
        <Switch v-model="switchOn" aria-label="Ask my misses more often" />
        <Switch v-model="switchOff" aria-label="Metronome" />
        <Switch
          :model-value="true"
          aria-label="Sync (on, unavailable)"
          disabled
        />
        <Switch
          :model-value="false"
          aria-label="Sync (off, unavailable)"
          disabled
        />
        <Switch v-model="compact" aria-label="Count in" compact />
      </div>
      <div class="flex flex-wrap items-center gap-6">
        <Stepper
          v-model="seconds"
          aria-label="Seconds per question"
          :min="1"
          :max="5"
          :format="formatSeconds"
        />
        <Stepper
          v-model="atMin"
          aria-label="At minimum"
          :min="1"
          :max="5"
          :format="formatSeconds"
        />
        <Stepper
          v-model="atMax"
          aria-label="At maximum"
          :min="1"
          :max="5"
          :format="formatSeconds"
        />
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-progress">
      <h2 id="ui-progress" class="text-section">Rings, timer, pips, avatar</h2>
      <div class="flex flex-wrap items-center gap-6">
        <ProgressRing :value="0.35" size="card" />
        <ProgressRing :value="1" size="card" done />
        <ProgressRing :value="0.4" size="row" />
        <ProgressRing :value="1" size="row" done />
        <ProgressRing :value="0.85" size="result" />
      </div>
      <div class="flex flex-wrap items-center gap-6">
        <GameTimer :seconds-left="4" :total="10" />
        <GameTimer :seconds-left="4" :total="10" frozen />
        <GameTimer :seconds-left="9" :total="10" />
        <MistakePips :used="0" :total="3" />
        <MistakePips :used="1" :total="3" />
        <MistakePips :used="2" :total="3" />
        <MistakePips :used="3" :total="3" />
      </div>
      <div class="flex flex-wrap items-center gap-4">
        <Avatar initials="AK" size="S" />
        <Avatar initials="AK" size="M" />
        <Avatar initials="AK" size="L" />
        <Avatar size="S" />
        <Avatar size="M" />
        <Avatar size="L" />
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-waiting">
      <h2 id="ui-waiting" class="text-section">Waiting tracks</h2>
      <div class="flex max-w-[360px] flex-col gap-4" data-testid="waiting">
        <ProgressTrack label="Determinate" :value="0.42" />
        <ProgressTrack label="Indeterminate" />
        <ProgressTrack label="Thin" :value="0.33" thin />
        <ProgressTrack label="Engraving" class="w-[120px]" />
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-notation">
      <h2 id="ui-notation" class="text-section">
        Panel, staff thumbnail, needs-work tag
      </h2>
      <div class="flex flex-wrap items-center gap-3">
        <NeedsWorkTag bars="15–18" :accuracy="0.71" />
        <NeedsWorkTag bars="9–12" />
      </div>
      <div class="grid gap-4 @rail/shell:grid-cols-3">
        <Panel padding="media">
          <StaffThumbnail bars="15–18" :accuracy="0.71">
            <svg viewBox="0 0 320 96" class="block w-full" aria-hidden="true">
              <rect
                x="112"
                y="18"
                width="128"
                height="60"
                rx="4"
                class="fill-warn-mark"
              />
              <line
                v-for="i in 5"
                :key="i"
                x1="12"
                x2="308"
                :y1="22 + i * 8"
                :y2="22 + i * 8"
                class="stroke-staff"
              />
              <g
                v-for="([x, step], i) in NOTES"
                :key="i"
                class="fill-note stroke-note"
              >
                <ellipse :cx="x" :cy="70 - step * 4" rx="5" ry="3.6" />
                <line
                  :x1="x + 4.5"
                  :x2="x + 4.5"
                  :y1="70 - step * 4"
                  :y2="44 - step * 4"
                  stroke-width="1.2"
                />
              </g>
            </svg>
          </StaffThumbnail>
          <p class="mt-2.5 text-title">With MIDI accuracy</p>
        </Panel>
        <Panel padding="media">
          <StaffThumbnail bars="9–12">
            <div class="h-24" />
          </StaffThumbnail>
          <p class="mt-2.5 text-title">Marked by hand</p>
        </Panel>
        <Panel padding="media">
          <StaffThumbnail bars="15–18" :accuracy="0.71" class="paper">
            <svg viewBox="0 0 320 96" class="block w-full" aria-hidden="true">
              <rect
                x="112"
                y="18"
                width="128"
                height="60"
                rx="4"
                class="fill-warn-mark"
              />
              <line
                v-for="i in 5"
                :key="i"
                x1="12"
                x2="308"
                :y1="22 + i * 8"
                :y2="22 + i * 8"
                class="stroke-staff"
              />
              <g
                v-for="([x, step], i) in NOTES"
                :key="i"
                class="fill-note stroke-note"
              >
                <ellipse :cx="x" :cy="70 - step * 4" rx="5" ry="3.6" />
                <line
                  :x1="x + 4.5"
                  :x2="x + 4.5"
                  :y1="70 - step * 4"
                  :y2="44 - step * 4"
                  stroke-width="1.2"
                />
              </g>
            </svg>
          </StaffThumbnail>
          <p class="mt-2.5 text-title">White paper</p>
        </Panel>
      </div>
      <div class="grid gap-4 @rail/shell:grid-cols-3">
        <Panel padding="media"
          ><p class="text-meta text-ink-2">media · 10px</p></Panel
        >
        <Panel padding="text"
          ><p class="text-meta text-ink-2">text · 16px</p></Panel
        >
        <Panel padding="side"
          ><p class="text-meta text-ink-2">side · 20px</p></Panel
        >
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-answers">
      <h2 id="ui-answers" class="text-section">Answer buttons</h2>
      <div class="flex flex-wrap gap-3">
        <AnswerButton label="E" state="default" />
        <AnswerButton label="E" state="correct" />
        <AnswerButton label="E" state="wrong" />
        <AnswerButton label="E" state="revealed" />
        <AnswerButton label="E" state="dim" />
        <AnswerButton label="E" state="disabled" />
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-piano">
      <h2 id="ui-piano" class="text-section">Piano keyboard</h2>
      <p class="text-meta text-ink-2" aria-live="polite">
        Last key: <span data-testid="last-key">{{ lastKey || 'none' }}</span>
      </p>
      <div class="h-[180px] max-w-[460px]">
        <PianoKeyboard from="C4" to="B4" @press="lastKey = $event" />
      </div>
      <div class="h-[180px]">
        <PianoKeyboard
          from="C3"
          to="B4"
          :keys="{
            C3: 'lit-right',
            E3: 'lit-left',
            G3: 'correct',
            A3: 'wrong',
            C4: 'revealed',
            'C#3': 'lit-right',
            'D#3': 'lit-left',
            'F#3': 'correct',
            'G#3': 'wrong',
            'A#3': 'revealed',
          }"
        />
      </div>
      <div class="h-[110px]">
        <PianoKeyboard from="C2" to="C7" :labels="false" readonly />
      </div>
      <div class="grid gap-4 @rail/shell:grid-cols-2">
        <div class="h-[160px]">
          <PianoKeyboard
            from="C4"
            to="B4"
            readonly
            :keys="{ C4: 'correct', E4: 'correct', G4: 'correct' }"
            :fingers="{ C4: 1, D4: 2, E4: 3, F4: 1, G4: 2, A4: 3, B4: 4 }"
            :crossovers="['F4']"
          />
        </div>
        <div class="h-[160px]">
          <PianoKeyboard from="C4" to="B4" disabled />
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-states">
      <h2 id="ui-states" class="text-section">
        Notice, status pill, empty state
      </h2>
      <InlineNotice
        icon="unplug"
        title="Keyboard disconnected"
        body="Playback and the on-screen piano still work."
        action="Reconnect"
      />
      <div class="max-w-[360px]">
        <InlineNotice
          icon="unplug"
          title="Keyboard disconnected"
          body="Playback and the on-screen piano still work."
          action="Reconnect"
        />
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <StatusPill icon="repeat" label="Looping 15–18" accent />
        <StatusPill
          icon="wifi-off"
          label="Offline · sync paused until you're back online"
        />
        <StatusPill label="Wait mode" />
      </div>
      <Panel>
        <EmptyState
          icon="search-x"
          title="No pieces match “Rachmaninoff”"
          body="Search looks at titles, composers and keys. Check the spelling or try a shorter word."
          action="Clear search"
        />
      </Panel>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-guides">
      <h2 id="ui-guides" class="text-section">Helper guides</h2>
      <InlineNotice
        heads-up
        icon="image"
        title="Photos and PDFs work too"
        body="Maestro can transcribe printed music from photos, screenshots or a PDF into a piece you can practise."
        action="Show me"
        dismissible
      />
      <div class="flex flex-wrap items-center gap-3">
        <Button
          ref="writeNotes"
          kind="ghost"
          icon="pencil"
          :label="writing ? 'Writing notes' : 'Write notes'"
          @press="writing = !writing"
        />
        <Button
          kind="ghost"
          label="Show tip"
          @press="tipTarget = writeNotes?.$el"
        />
        <Button kind="ghost" label="Open guide" @press="guideOpen = true" />
      </div>
      <Tip
        :target="tipTarget"
        action="Turn it on"
        @dismiss="tipTarget = undefined"
        @action="(writing = true), (tipTarget = undefined)"
      >
        <strong>Clicks select in this mode.</strong> To write notes with the
        mouse, turn on <strong>Write notes</strong> (N).
      </Tip>
      <GuideDialog
        v-model:open="guideOpen"
        icon="music"
        title="Bring in a piece to practise"
        primary="Import a piece"
        primary-icon="plus"
        own="Write a new piece anyway"
      >
        New piece is for writing music from scratch in the editor. To learn a
        piece you already have, import it from a MusicXML file, photos of
        printed music or a PDF.
      </GuideDialog>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="ui-overlays">
      <h2 id="ui-overlays" class="text-section">Dialog and bottom sheet</h2>
      <div class="flex flex-wrap gap-3">
        <Button kind="ghost" label="Open dialog" @press="dialogOpen = true" />
        <Button
          kind="ghost"
          label="Open bottom sheet"
          @press="sheetOpen = true"
        />
      </div>
      <Dialog v-model:open="dialogOpen" title="Import a piece">
        <p class="text-ink-2">
          Choose a MusicXML file exported from a notation app.
        </p>
        <template #footer>
          <Button kind="ghost" label="Cancel" @press="dialogOpen = false" />
          <Button kind="primary" icon="plus" label="Choose file" />
        </template>
      </Dialog>
      <BottomSheet v-model:open="sheetOpen" title="Tempo">
        <div class="flex items-center justify-between py-2">
          <span class="text-body">Count in</span>
          <Switch v-model="compact" aria-label="Count in" />
        </div>
      </BottomSheet>
    </section>
  </div>
</template>
