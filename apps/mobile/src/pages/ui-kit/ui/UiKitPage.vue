<script setup lang="ts">
// Developer page (DEVELOPMENT_TOOLS builds only): every shared UI component in its
// states, for checking against Penpot in light and dark. Pressed states show
// while a finger is down. The "Try it" controls are driven by e2e/ui-kit.yaml.
import { ref } from 'nativescript-vue'
import { activeTab, goBack } from '@/shared/lib/navigation'
import { AnswerButton } from '@/shared/ui/answer-button'
import { Avatar } from '@/shared/ui/avatar'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Chip } from '@/shared/ui/chip'
import { Dialog } from '@/shared/ui/dialog'
import { EmptyState } from '@/shared/ui/empty-state'
import { GameTimer } from '@/shared/ui/game-timer'
import { InlineNotice } from '@/shared/ui/inline-notice'
import { MistakePips } from '@/shared/ui/mistake-pips'
import { NavBar } from '@/shared/ui/nav-bar'
import { NeedsWorkTag } from '@/shared/ui/needs-work-tag'
import { Panel } from '@/shared/ui/panel'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { ProgressRing } from '@/shared/ui/progress-ring'
import { ScreenTitle } from '@/shared/ui/screen-title'
import { SearchField } from '@/shared/ui/search-field'
import { SegmentedControl } from '@/shared/ui/segmented'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import { StatusPill } from '@/shared/ui/status-pill'
import { Stepper } from '@/shared/ui/stepper'
import { Switch } from '@/shared/ui/switch'

const switchOn = ref(false)
const seconds = ref(3)
const view = ref('sheet')
const lastKey = ref('none')
const query = ref('')
const paper = ref('white')
const chip = ref('all')
const dialogOpen = ref(false)
const sheetOpen = ref(false)
const tempo = ref(80)

const VIEWS = [
  { value: 'sheet', label: 'Sheet', icon: 'music' as const },
  { value: 'falling', label: 'Falling notes', icon: 'list' as const },
]
const PAPER = [
  { value: 'white', label: 'White paper' },
  { value: 'match', label: 'Match theme' },
]
const LAYOUT = [
  { value: 'page', label: 'Page', icon: 'file-text' as const },
  { value: 'continuous', label: 'Continuous', icon: 'align-justify' as const },
]
const ANSWERS = [
  'default',
  'correct',
  'wrong',
  'revealed',
  'dim',
  'disabled',
] as const
const secondsText = (n: number) => `${n} s`
</script>

<template>
  <Page actionBarHidden="true">
    <GridLayout rows="auto, *">
      <NavBar row="0" back="Developer" @back="goBack(activeTab)" />
      <ScrollView row="1">
        <StackLayout class="kit">
          <ScreenTitle text="UI kit" />

          <Label text="Try it" class="kit-h" />
          <GridLayout columns="auto, *" class="kit-row">
            <Switch
              v-model="switchOn"
              col="0"
              accessibilityLabel="Demo switch"
            />
            <Label
              col="1"
              :text="switchOn ? 'Switch is on' : 'Switch is off'"
              class="kit-note kit-side"
            />
          </GridLayout>
          <GridLayout columns="auto, *" class="kit-row">
            <Stepper
              v-model="seconds"
              col="0"
              :min="1"
              :max="5"
              :step="1"
              :format="secondsText"
            />
            <Label
              col="1"
              :text="`Stepper at ${seconds}`"
              class="kit-note kit-side"
            />
          </GridLayout>
          <SegmentedControl v-model="view" :items="VIEWS" class="kit-row" />
          <Label :text="`Selected: ${view}`" class="kit-note kit-row" />
          <PianoKeyboard
            from="C4"
            to="B4"
            labels
            class="kit-row"
            @press="lastKey = $event"
          />
          <Label :text="`Last key: ${lastKey}`" class="kit-note kit-row" />

          <Label text="Button" class="kit-h" />
          <WrapLayout class="kit-wrap">
            <Button
              kind="primary"
              size="sm"
              icon="plus"
              label="Start practising"
            />
            <Button
              kind="primary"
              size="md"
              icon="plus"
              label="Start practising"
            />
            <Button
              kind="primary"
              size="touch"
              icon="plus"
              label="Start practising"
            />
            <Button
              kind="primary"
              size="lg"
              icon="plus"
              label="Start practising"
            />
            <Button kind="primary" icon="plus" label="Importing…" loading />
            <Button
              kind="primary"
              icon="plus"
              label="Start practising"
              disabled
            />
            <Button kind="ghost" icon="play" label="Listen first" />
            <Button kind="ghost" icon="play" label="Listen first" loading />
            <Button kind="ghost" icon="play" label="Listen first" disabled />
            <Button kind="ghost" label="Back to exercises" />
          </WrapLayout>
          <WrapLayout class="kit-wrap">
            <Button kind="icon" size="sm" icon="x" label="Close" />
            <Button kind="icon" size="md" icon="x" label="Close" />
            <Button kind="icon" size="touch" icon="x" label="Close" />
            <Button kind="icon" size="lg" icon="x" label="Close" />
            <Button kind="icon" icon="x" label="Close" loading />
            <Button kind="icon" icon="x" label="Close" disabled />
            <Button kind="icon-plain" size="sm" icon="x" label="Close" />
            <Button kind="icon-plain" icon="x" label="Close" />
            <Button kind="icon-plain" icon="x" label="Close" loading />
            <Button kind="icon-plain" icon="x" label="Close" disabled />
          </WrapLayout>
          <WrapLayout class="kit-wrap">
            <Button kind="play" size="md" label="Play" />
            <Button kind="play" size="md" label="Pause" playing />
            <Button kind="play" size="md" label="Play" loading />
            <Button kind="play" size="md" label="Play" disabled />
            <Button kind="play" size="lg" label="Play" />
            <Button kind="play" size="lg" label="Pause" playing />
            <Button kind="play" size="lg" label="Play" loading />
            <Button kind="play" size="lg" label="Play" disabled />
          </WrapLayout>

          <Label text="Chip" class="kit-h" />
          <WrapLayout class="kit-wrap">
            <Chip
              label="All"
              :count="14"
              :selected="chip === 'all'"
              @press="chip = 'all'"
            />
            <Chip
              label="In progress"
              :count="6"
              :selected="chip === 'progress'"
              @press="chip = 'progress'"
            />
            <Chip
              label="Needs work"
              :count="3"
              :selected="chip === 'work'"
              @press="chip = 'work'"
            />
            <Chip
              label="Learned"
              :selected="chip === 'learned'"
              @press="chip = 'learned'"
            />
          </WrapLayout>

          <Label text="SegmentedControl" class="kit-h" />
          <SegmentedControl v-model="paper" :items="PAPER" class="kit-row" />
          <SegmentedControl
            model-value="page"
            :items="LAYOUT"
            class="kit-row"
          />
          <SegmentedControl
            model-value="falling"
            :items="VIEWS"
            icons-only
            class="kit-row"
          />

          <Label text="SearchField" class="kit-h" />
          <SearchField
            v-model="query"
            placeholder="Search title, composer or key"
            class="kit-row"
          />
          <SearchField
            model-value="Debussy"
            placeholder="Search title, composer or key"
            class="kit-row"
          />

          <Label text="Switch" class="kit-h" />
          <WrapLayout class="kit-wrap">
            <Switch :model-value="true" accessibilityLabel="On" />
            <Switch :model-value="false" accessibilityLabel="Off" />
            <Switch
              :model-value="true"
              disabled
              accessibilityLabel="On, disabled"
            />
            <Switch
              :model-value="false"
              disabled
              accessibilityLabel="Off, disabled"
            />
            <Switch
              :model-value="true"
              compact
              accessibilityLabel="Compact on"
            />
            <Switch
              :model-value="false"
              compact
              accessibilityLabel="Compact off"
            />
          </WrapLayout>

          <Label text="Stepper" class="kit-h" />
          <WrapLayout class="kit-wrap">
            <Stepper v-model="tempo" :min="40" :max="200" :step="5" />
            <Stepper
              :model-value="1"
              :min="1"
              :max="5"
              :step="1"
              :format="secondsText"
            />
            <Stepper
              :model-value="5"
              :min="1"
              :max="5"
              :step="1"
              :format="secondsText"
            />
          </WrapLayout>

          <Label text="NeedsWorkTag" class="kit-h" />
          <WrapLayout class="kit-wrap">
            <NeedsWorkTag bars="15–18" :accuracy="0.71" />
            <NeedsWorkTag bars="9–12" />
          </WrapLayout>

          <Label text="ProgressRing" class="kit-h" />
          <WrapLayout class="kit-wrap kit-center">
            <ProgressRing size="card" :value="0.3" />
            <ProgressRing size="card" :value="0.75" />
            <ProgressRing size="card" :value="1" learned />
            <ProgressRing size="row" :value="0.3" />
            <ProgressRing size="row" :value="1" learned />
            <ProgressRing size="result" :value="0.85" />
          </WrapLayout>

          <Label text="GameTimer" class="kit-h" />
          <WrapLayout class="kit-wrap">
            <GameTimer :seconds-left="4" :total="6" />
            <GameTimer :seconds-left="1" :total="6" />
            <GameTimer :seconds-left="6" :total="6" />
            <GameTimer :seconds-left="4" :total="6" frozen />
          </WrapLayout>

          <Label text="MistakePips" class="kit-h" />
          <WrapLayout class="kit-wrap">
            <MistakePips :used="0" :total="3" />
            <MistakePips :used="1" :total="3" />
            <MistakePips :used="3" :total="3" />
          </WrapLayout>

          <Label text="Avatar" class="kit-h" />
          <WrapLayout class="kit-wrap kit-center">
            <Avatar initials="AK" size="S" />
            <Avatar initials="AK" size="M" />
            <Avatar initials="AK" size="L" />
            <Avatar size="S" />
            <Avatar size="M" />
            <Avatar size="L" />
          </WrapLayout>

          <Label text="Panel" class="kit-h" />
          <Panel padding="text" class="kit-row">
            <Label text="Text panel" class="kit-strong" />
            <Label
              text="16pt padding, hairline and the Rest shadow."
              textWrap="true"
              class="kit-note"
            />
          </Panel>
          <Panel padding="media" class="kit-row">
            <StaffThumbnail height="64" class="paper">
              <StackLayout class="kit-staff">
                <StackLayout v-for="i in 5" :key="i" class="kit-line" />
              </StackLayout>
            </StaffThumbnail>
          </Panel>

          <Label text="StaffThumbnail" class="kit-h" />
          <StaffThumbnail
            bars="15–18"
            :accuracy="0.71"
            height="96"
            class="paper kit-row"
          >
            <StackLayout class="kit-staff">
              <StackLayout v-for="i in 5" :key="i" class="kit-line" />
            </StackLayout>
          </StaffThumbnail>
          <StaffThumbnail bars="9–12" height="96" class="paper kit-row">
            <StackLayout class="kit-staff">
              <StackLayout v-for="i in 5" :key="i" class="kit-line" />
            </StackLayout>
          </StaffThumbnail>

          <Label text="AnswerButton" class="kit-h" />
          <GridLayout columns="*, *, *, *, *, *" class="kit-row">
            <AnswerButton
              v-for="(s, i) in ANSWERS"
              :key="s"
              :col="i"
              label="E"
              :state="s"
              class="kit-answer"
            />
          </GridLayout>

          <Label text="PianoKeyboard" class="kit-h" />
          <PianoKeyboard
            from="C4"
            to="B4"
            labels
            :keys="{
              C4: 'correct',
              D4: 'wrong',
              E4: 'revealed',
              'C#4': 'correct',
              'D#4': 'wrong',
              'F#4': 'revealed',
            }"
            class="kit-row"
          />
          <PianoKeyboard
            from="C3"
            to="B4"
            labels
            :keys="{
              G3: 'lit-left',
              B3: 'lit-left',
              'F#3': 'lit-left',
              E4: 'lit-right',
              'C#4': 'lit-right',
              'A#4': 'lit-right',
            }"
            class="kit-row"
          />
          <PianoKeyboard
            from="C2"
            to="C7"
            :labels="false"
            height="120"
            class="kit-row"
          />
          <PianoKeyboard
            from="C4"
            to="E5"
            readonly
            :fingers="{
              C4: 1,
              D4: 2,
              E4: 3,
              F4: 1,
              G4: 2,
              A4: 3,
              B4: 4,
              C5: 5,
            }"
            :crossovers="['F4']"
            class="kit-row"
          />
          <PianoKeyboard
            from="C4"
            to="B4"
            disabled
            height="120"
            class="kit-row"
          />

          <Label text="InlineNotice" class="kit-h" />
          <InlineNotice
            icon="unplug"
            title="MIDI keyboard disconnected"
            body="Playback and the on-screen piano still work."
            action="Reconnect"
            class="kit-row"
          />
          <InlineNotice
            icon="wifi-off"
            title="Offline"
            body="Everything keeps working; sync waits until you're back online."
            class="kit-row"
          />

          <Label text="StatusPill" class="kit-h" />
          <WrapLayout class="kit-wrap">
            <StatusPill icon="repeat" label="Looping bars 15–18" accent />
            <StatusPill icon="wifi-off" label="Offline" />
            <StatusPill label="Wait mode" />
          </WrapLayout>

          <Label text="EmptyState" class="kit-h" />
          <EmptyState
            icon="search-x"
            title="No scores match “Rachmaninoff”"
            body="Check the spelling, or search by composer or key."
            action="Clear search"
          />

          <Label text="Dialog and BottomSheet" class="kit-h" />
          <WrapLayout class="kit-wrap">
            <Button
              kind="ghost"
              label="Open dialog"
              @press="dialogOpen = true"
            />
            <Button kind="ghost" label="Open sheet" @press="sheetOpen = true" />
          </WrapLayout>
          <Dialog v-model:open="dialogOpen" title="Import a score">
            <Label
              text="Choose a MusicXML file exported from a notation app."
              textWrap="true"
              class="kit-note"
            />
            <Button
              kind="primary"
              label="Choose file"
              class="kit-row"
              @press="dialogOpen = false"
            />
          </Dialog>
          <BottomSheet v-model:open="sheetOpen" title="Tempo">
            <Stepper v-model="tempo" :min="40" :max="200" :step="5" />
            <Button
              kind="primary"
              label="Done"
              class="kit-row"
              @press="sheetOpen = false"
            />
          </BottomSheet>
        </StackLayout>
      </ScrollView>
    </GridLayout>
  </Page>
</template>

<style>
.kit {
  padding: 16 16 48 16;
}
.kit-h {
  margin-top: 28;
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
}
.kit-row {
  margin-top: 12;
}
.kit-wrap {
  margin-top: 4;
}
.kit-wrap > * {
  margin: 8 8 0 0;
  horizontal-align: left;
}
.kit-center > * {
  vertical-align: center;
}
.kit-note {
  vertical-align: center;
  font-size: 15;
  color: var(--ink-2);
}
.kit-side {
  margin-left: 12;
}
.kit-strong {
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.kit-answer {
  height: 64;
  margin: 0 3;
}
.kit-staff {
  margin: 0 12;
  vertical-align: center;
}
.kit-line {
  height: 1;
  margin-bottom: 7;
  background-color: var(--staff);
}
</style>
