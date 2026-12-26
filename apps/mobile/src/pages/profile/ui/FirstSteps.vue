<script setup lang="ts">
// First steps (FEATURES.md › First steps), as on web: the basics in groups,
// one open at a time, with each group's optional steps under a line, and last
// a MIDI keyboard to connect. Once the basics are done only the optional
// steps stay, as Next challenges, and with those done too nothing shows. Hide
// leaves the heading, with Show. Pressing a step opens the place for it; one
// that needs another first is muted and says which. `kept` is what the steps
// are worked out from.
import { computed, ref, watch } from 'nativescript-vue'
import type { EventData, View } from '@nativescript/core'
import {
  firstSteps,
  firstStepsDone,
  type FirstStep,
  type FirstStepGroup,
  type Kept,
} from '@piano-staff/core'
import { openCollection } from '@/features/collections'
import { useAdapters } from '@/shared/adapters'
import { askedSteps } from '@/shared/lib/first-steps'
import { activeTab, backToRoot, openPage } from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { Icon, type IconName } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import StepRow from './StepRow.vue'

const props = defineProps<{ kept: Kept }>()
/** a group a message named is open: bring it into view */
const emit = defineEmits<{ show: [group: View]; signIn: [] }>()

const { preferences } = useAdapters()
const shown = usePreference('firstSteps')
const groups = computed(() =>
  firstSteps(props.kept, firstStepsDone(preferences)),
)
const left = (steps: FirstStep[]) => steps.some((s) => !s.done)
const basics = computed(() => groups.value.flatMap((g) => g.basics))
const optional = computed(() => groups.value.flatMap((g) => g.optional))
const learning = computed(() => left(basics.value))
const counted = computed(() => (learning.value ? basics.value : optional.value))
const doneOf = (steps: FirstStep[]) =>
  `${steps.filter((s) => s.done).length} of ${steps.length}`

// a section of its own, open for all to see, until a keyboard is connected
const midiStep = computed(
  () => learning.value && optional.value.find((s) => s.id === 'midi' && !s.done),
)
const folded = computed(() => groups.value.filter((g) => g.id !== 'midi'))

type Step = FirstStep & { line?: false; said: boolean }
const rowsOf = (steps: FirstStep[]): Step[] =>
  // the steps after it wait for the same: said once
  steps.map((s, i) => ({ ...s, said: !!s.first && s.first !== steps[i - 1]?.first }))
/** a group's rows, with a line before the optional ones */
const listOf = (g: FirstStepGroup): ({ line: true } | Step)[] => [
  ...rowsOf(g.basics),
  ...(g.basics.length && g.optional.length ? [{ line: true as const }] : []),
  ...rowsOf(g.optional),
]

// the group a message named, else the first with a basic step left
const open = ref(folded.value.find((g) => left(g.basics))?.id)
const views = new Map<string, View>()
const onGroup = (id: string, e: EventData) => views.set(id, e.object as View)
watch(
  askedSteps,
  (asked) => {
    if (!asked) return
    if (asked !== 'midi') open.value = asked
    askedSteps.value = undefined
    // once the group's steps are laid out
    setTimeout(() => {
      const view = views.get(asked)
      if (view) emit('show', view)
    }, 400)
  },
  { immediate: true },
)

// as in the navigation
const ICONS: Record<FirstStepGroup['id'], IconName> = {
  midi: 'keyboard-music',
  scores: 'library-big',
  exercises: 'target',
  collections: 'bookmark',
  settings: 'sliders-horizontal',
  account: 'user-round',
}

function tab(id: string) {
  backToRoot('library')
  activeTab.value = id
}
// where a step is done: a score to play is the one being learned, else the
// newest; a collection to fill is the first one
const PLAYED = ['play', 'practise-10', 'practise-30', 'practise-60', 'week']
function go(step: FirstStep) {
  if (step.done || step.first) return
  const { pieces, collections } = props.kept
  if (PLAYED.includes(step.id) && pieces.length) {
    const piece =
      pieces.find((p) => p.stage === 'learning') ??
      [...pieces].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]!
    return openPage('practice', 'library', {
      props: { pieceId: piece.id, frame: 'library' },
    })
  }
  if (step.id === 'shared')
    return openPage('shared', 'library', { props: { frame: 'library' } })
  if (step.id === 'sign-in') return emit('signIn')
  if (step.id === 'midi')
    return openPage('settings', 'library', { props: { section: 'midi' } })
  const group = groups.value.find((g) =>
    [...g.basics, ...g.optional].some((s) => s.id === step.id),
  )!.id
  if (group === 'settings') return openPage('settings', 'library')
  if (group === 'exercises') return tab('exercises')
  if (group === 'scores') return tab('library')
  tab('collections')
  if (step.id !== 'collection' && collections.length)
    openCollection(collections[0]!.id)
}
</script>

<template>
  <StackLayout v-if="learning || left(optional)" class="steps">
    <GridLayout columns="auto, auto, *, auto">
      <Label
        col="0"
        :text="learning ? 'First steps' : 'Next challenges'"
        class="section-title"
        accessibilityRole="header"
      />
      <Label
        col="1"
        :text="`${doneOf(counted)} done`"
        class="section-aside profile-aside"
      />
      <StackLayout
        col="3"
        class="section-link"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`${shown ? 'Hide' : 'Show'} ${learning ? 'first steps' : 'next challenges'}`"
        @tap="shown = !shown"
      >
        <Label
          :text="shown ? 'Hide' : 'Show'"
          height="44"
          class="section-link-text"
        />
      </StackLayout>
    </GridLayout>
    <Panel v-if="shown" class="steps-panel">
      <template v-if="learning">
        <StackLayout
          v-for="(g, i) in folded"
          :key="g.id"
          :class="{ 'steps-divider': i > 0 }"
          @loaded="onGroup(g.id, $event)"
        >
          <GridLayout
            columns="auto, *, auto, auto"
            class="steps-group"
            accessible="true"
            accessibilityRole="button"
            :accessibilityLabel="`${g.name}, ${g.basics.length ? `${doneOf(g.basics)} done` : 'Optional'}`"
            :accessibilityHint="open === g.id ? 'Closes the steps' : 'Shows the steps'"
            @tap="open = open === g.id ? undefined : g.id"
          >
            <GridLayout col="0" class="steps-tile">
              <Icon :name="ICONS[g.id]" :size="18" class="steps-tile-glyph" />
            </GridLayout>
            <Label col="1" :text="g.name" class="steps-name" />
            <Label
              col="2"
              :text="g.basics.length ? doneOf(g.basics) : 'Optional'"
              class="steps-meta"
            />
            <Icon
              col="3"
              :name="open === g.id ? 'chevron-up' : 'chevron-down'"
              :size="18"
              class="steps-chevron"
            />
          </GridLayout>
          <StackLayout v-if="open === g.id" class="steps-list">
            <template v-for="s in listOf(g)" :key="s.line ? 'line' : s.id">
              <GridLayout v-if="s.line" columns="auto, *" class="steps-optional">
                <Label col="0" text="Optional" class="steps-optional-text" />
                <StackLayout col="1" class="steps-optional-line" />
              </GridLayout>
              <StepRow v-else :step="s" :said="s.said" @go="go(s)" />
            </template>
          </StackLayout>
        </StackLayout>
        <GridLayout
          v-if="midiStep"
          columns="auto, *, auto, auto"
          class="steps-group steps-midi steps-divider"
          accessible="true"
          accessibilityRole="button"
          :accessibilityLabel="`${midiStep.label}, optional`"
          @loaded="onGroup('midi', $event)"
          @tap="go(midiStep)"
        >
          <GridLayout col="0" class="steps-tile">
            <Icon :name="ICONS.midi" :size="18" class="steps-tile-glyph" />
          </GridLayout>
          <StackLayout col="1" class="steps-midi-text">
            <Label :text="midiStep.label" textWrap="true" class="steps-midi-name" />
            <Label
              text="Answer drills and practise scores on your own keys."
              textWrap="true"
              class="steps-midi-meta"
            />
          </StackLayout>
          <Label col="2" text="Optional" class="steps-meta" />
          <Icon col="3" name="chevron-right" :size="16" class="steps-chevron" />
        </GridLayout>
      </template>
      <StackLayout v-else class="steps-list steps-next">
        <StepRow
          v-for="s in rowsOf(optional)"
          :key="s.id"
          :step="s"
          :said="s.said"
          @go="go(s)"
        />
      </StackLayout>
    </Panel>
  </StackLayout>
</template>

<style>
.steps {
  margin-top: 24;
}
.panel.steps-panel {
  margin-top: 12;
  padding: 0;
}
.steps-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.steps-group {
  padding: 10 18;
}
.steps-midi {
  padding: 12 18;
}
.steps-tile {
  width: 36;
  height: 36;
  border-radius: 8;
  background-color: var(--accent-soft);
  vertical-align: center;
}
.steps-tile-glyph {
  color: var(--accent);
  horizontal-align: center;
  vertical-align: center;
}
.steps-name {
  margin-left: 12;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
  vertical-align: center;
}
.steps-midi-text {
  margin-left: 12;
  vertical-align: center;
}
.steps-midi-name {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.steps-midi-meta {
  font-size: 13;
  color: var(--ink-2);
}
.steps-meta {
  margin-left: 10;
  font-family: Figtree-Medium;
  font-size: 13;
  color: var(--ink-2);
  vertical-align: center;
}
.steps-chevron {
  margin-left: 8;
  color: var(--ink-2);
  vertical-align: center;
}
.steps-list {
  padding-bottom: 10;
}
.steps-next {
  padding-top: 10;
}
.steps-optional {
  padding: 8 18 6 18;
}
.steps-optional-text {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.steps-optional-line {
  height: 1;
  margin-left: 12;
  background-color: var(--hair);
  vertical-align: center;
}
</style>
