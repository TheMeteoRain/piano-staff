<script setup lang="ts">
// Settings on the phone, reached from Profile, as on the web phone layout:
// a search over every setting's label, help line and option labels, a row
// of category chips (All, the categories, and Developer in DEVELOPMENT_TOOLS
// builds) that picks what the column shows, and grouped lists of only what
// changes something real here (PRODUCT.md): drill rounds and how fast the
// note drills go, note sounds, calibrating the sound, the MIDI keyboard, appearance, the scores on
// this phone, the tips, saving and restoring a backup, and about the app: the
// update log with its version, privacy and the open-source licences.
// Typing selects All, and clearing returns to the category picked before.
// Choices and numbers open the platform's action sheet; every change is
// saved through the Preferences port as it is made.
import {
  Dialogs,
  Utils,
  type EventData,
  type ScrollView,
  type View,
} from '@nativescript/core'
import { computed, ref, watch } from 'nativescript-vue'
import {
  deleteAllData,
  deleteAllLine,
  libraryStorageLabel,
  MATCH_THEME_LINE,
  PREFERENCE_RANGES,
  resetGuides,
  resetSettings,
  searchSettings,
  SETTINGS,
  SETTINGS_CATEGORIES,
  type SettingsCategory,
} from '@piano-staff/core'
import { BackupSheets } from '@/features/backup'
import { CalibrateSound, useSoundOutput } from '@/features/calibrate-sound'
import { useAdapters } from '@/shared/adapters'
import { useAccountUser } from '@/shared/lib/account'
import { tried } from '@/shared/lib/first-steps'
import { activeTab, goBack, openPage, taskIn } from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Chip } from '@/shared/ui/chip'
import { EmptyState } from '@/shared/ui/empty-state'
import { Icon } from '@/shared/ui/icon'
import { NavBar } from '@/shared/ui/nav-bar'
import { ScreenTitle } from '@/shared/ui/screen-title'
import { SearchField } from '@/shared/ui/search-field'
import { Switch } from '@/shared/ui/switch'
import { loadLicences } from '../model/licences'
import MidiSettings from './MidiSettings.vue'
import SettingsRow from './SettingsRow.vue'

const DEVELOPMENT_TOOLS = __DEVELOPMENT_TOOLS__
const adapters = useAdapters()
const { scores, preferences } = adapters
const user = useAccountUser()

const roundLength = usePreference('roundLength')
const weightMisses = usePreference('weightMisses')
const ownPace = usePreference('ownPace')
const getReady = usePreference('leadInAfterPause')
const noteSounds = usePreference('noteSounds')
const theme = usePreference('theme')
const whitePaper = usePreference('whitePaper')
const barNumbers = usePreference('barNumbers')
const tipsAndGuides = usePreference('tipsAndGuides')
const seenGuides = usePreference('seenGuides')
const speeds = {
  noteTravelSeconds: usePreference('noteTravelSeconds'),
  noteWaitSeconds: usePreference('noteWaitSeconds'),
  noteAnswerSeconds: usePreference('noteAnswerSeconds'),
}

// the rows the phone has: no installing and no service worker
const PHONE_ROWS = new Set([
  'round-length',
  'weight-misses',
  'own-pace',
  'travel',
  'get-ready',
  'wait',
  'answer-time',
  'note-sounds',
  'calibrate-sound',
  'use-midi',
  'check-midi',
  'theme',
  'paper',
  'bar-numbers',
  'stored',
  'tips',
  'tips-again',
  'back-up',
  'restore',
  'reset',
  'delete-all',
  'version',
  'update-log',
  'privacy',
  'licences',
  'notice',
  ...(DEVELOPMENT_TOOLS ? ['developer-pages'] : []),
])
// search finds Open-source licences by any part's name too
const partNames = ref<string[]>([])
loadLicences()
  .then(
    (parts) =>
      (partNames.value = parts.flatMap((p) => [p.name, ...p.keywords])),
  )
  .catch(() => undefined)
const rows = computed(() =>
  SETTINGS.filter((s) => PHONE_ROWS.has(s.id)).map((s) => {
    if (s.id === 'stored')
      return {
        ...s,
        help: user.value
          ? 'Your online account keeps a copy too.'
          : 'Kept on this phone only. Uninstalling the app removes them.',
      }
    if (s.id === 'delete-all' && user.value)
      return { ...s, help: `${s.help} Your online account keeps its copy.` }
    if (s.id === 'version')
      return { ...s, help: __APP_VERSION__ }
    if (s.id === 'developer-pages')
      return { ...s, help: 'UI kit and notation proof' }
    if (s.id === 'licences')
      return { ...s, keywords: [...(s.keywords ?? []), ...partNames.value] }
    if (s.id === 'paper' && !whitePaper.value)
      return { ...s, help: MATCH_THEME_LINE }
    return s
  }),
)
const CATEGORIES = SETTINGS_CATEGORIES.filter(
  (c) => DEVELOPMENT_TOOLS || c.id !== 'developer',
)

type Pick = 'all' | SettingsCategory
const category = ref<Pick>('all')
const query = ref('')
// the category to return to when the search is cleared
let before: Pick = 'all'
watch(query, (q, old) => {
  if (q.trim() && !old.trim()) {
    before = category.value
    category.value = 'all'
  } else if (!q.trim() && old.trim()) category.value = before
})
const search = computed(() =>
  query.value.trim() ? searchSettings(rows.value, query.value) : undefined,
)
const noResults = computed(() => search.value?.matches.size === 0)
// a narrowed search whose category loses every match widens to All
watch(search, (s) => {
  if (s && category.value !== 'all' && !s.counts[category.value])
    category.value = 'all'
})
function pick(id: Pick) {
  if (count(id) === 0) return
  // with no results the chips browse: the search makes way
  if (noResults.value) {
    before = id
    query.value = ''
  }
  category.value = id
}
const count = (id: Pick) => {
  const s = search.value
  if (!s || s.matches.size === 0) return undefined
  return id === 'all' ? s.matches.size : (s.counts[id] ?? 0)
}

/** A row's text, or undefined when the search leaves it out. */
function row(id: string) {
  const s = rows.value.find((r) => r.id === id)
  if (!s) return undefined
  if (!search.value) return { label: s.label, help: s.help }
  if (!search.value.matches.has(id)) return undefined
  return {
    label: s.label,
    help: s.help,
    highlight: search.value.matches.get(id),
  }
}
const shows = (id: SettingsCategory) =>
  (category.value === 'all' || category.value === id) &&
  (!search.value || !!search.value.counts[id])
const searching = computed(() => !!search.value)
/** The shown rows of a group, in order, for its dividers. */
const shown = <T extends string>(ids: T[]) => ids.filter((id) => row(id))

interface Choice<T> {
  value: T
  label: string
}
const THEMES: Choice<'system' | 'light' | 'dark'>[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]
const PAPERS: Choice<boolean>[] = [
  { value: true, label: 'White paper' },
  { value: false, label: 'Match theme' },
]
const BAR_NUMBERS: Choice<'lines' | 'every'>[] = [
  { value: 'lines', label: 'Each line' },
  { value: 'every', label: 'Every measure' },
]
const labelOf = <T,>(choices: Choice<T>[], value: T) =>
  choices.find((c) => c.value === value)!.label

/** Asks for one of `choices` in the action sheet; undefined if cancelled. */
async function choose<T>(title: string, choices: Choice<T>[]) {
  const picked = await Dialogs.action({
    title,
    cancelButtonText: 'Cancel',
    actions: choices.map((c) => c.label),
  })
  return choices.find((c) => c.label === picked)
}
const numbers = (min: number, max: number, step: number, unit = '') =>
  Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, i) => ({
    value: min + i * step,
    label: `${min + i * step}${unit}`,
  }))

async function chooseRounds() {
  const { min, max } = PREFERENCE_RANGES.roundLength
  const c = await choose('Round length', numbers(min, max, 5))
  if (c) roundLength.value = c.value
}

// the note drills' speeds, in whole seconds
const SPEEDS = [
  {
    id: 'travel',
    key: 'noteTravelSeconds',
    label: 'Note travel time',
    paced: false,
  },
  {
    id: 'wait',
    key: 'noteWaitSeconds',
    label: 'Wait between notes',
    paced: true,
  },
  {
    id: 'answer-time',
    key: 'noteAnswerSeconds',
    label: 'Time to answer',
    paced: true,
  },
] as const
async function chooseSeconds(speed: (typeof SPEEDS)[number]) {
  // with own pace there is no wait and no time limit to set
  if (speed.paced && ownPace.value) return
  const { min, max } = PREFERENCE_RANGES[speed.key]
  const c = await choose(speed.label, numbers(min, max, 1, ' s'))
  if (c) speeds[speed.key].value = c.value
}
const seconds = (n: number) => `${n} ${n === 1 ? 'second' : 'seconds'}`

async function chooseTheme() {
  const c = await choose('Theme', THEMES)
  if (c) theme.value = c.value
}
async function choosePaper() {
  const c = await choose('Music in dark mode', PAPERS)
  if (c) whitePaper.value = c.value
}
async function chooseBarNumbers() {
  const c = await choose('Measure numbers', BAR_NUMBERS)
  if (c) barNumbers.value = c.value
}

const calibrating = ref(false)
const sound = useSoundOutput(() => false)

// opened for one section (First steps' MIDI keyboard): it is brought up
const props = defineProps<{ section?: 'midi' }>()
let scroll: ScrollView | undefined
function onMidi(e: EventData) {
  const group = e.object as View
  if (props.section === 'midi')
    // once the page is laid out
    setTimeout(() => {
      const at = scroll && group.getLocationRelativeTo(scroll)
      if (at) scroll!.scrollToVerticalOffset(at.y, false)
    }, 400)
}
function onShown() {
  tried.add('settings')
  taskIn.value = activeTab.value
  void readStored()
}

// the scores kept on this phone and their size
const stored = ref('')
async function readStored() {
  const pieces = await scores.list()
  const hashes = [...new Set(pieces.map((p) => p.scoreHash))]
  const sizes = await Promise.all(
    hashes.map(async (h) => (await scores.file(h))?.byteLength ?? 0),
  )
  stored.value = libraryStorageLabel(
    pieces.length,
    sizes.reduce((a, b) => a + b, 0),
  )
}

const backupSheets = ref<InstanceType<typeof BackupSheets>>()
const savingBackup = ref(false)

async function reset() {
  const ok = await Dialogs.confirm({
    title: 'Reset settings?',
    message:
      'Every setting on this page goes back to its default. Your scores, progress and profile stay.',
    okButtonText: 'Reset settings',
    cancelButtonText: 'Cancel',
  })
  if (ok) resetSettings(preferences)
}

// Delete local data: a sheet asks, naming what there is; then the app
// starts again on the empty Library
const deleteOpen = ref(false)
const deleteLine = ref('')
const deleting = ref<'no' | 'now' | 'failed'>('no')
async function askDelete() {
  const { collections, practice, drillResults } = adapters
  const [pieces, sets, practised, drills] = await Promise.all([
    scores.list(),
    collections.list(),
    practice.list(),
    drillResults.list(),
  ])
  deleteLine.value = deleteAllLine(
    {
      pieces: pieces.length,
      collections: sets.length,
      practised: practised.length,
      drills: drills.length,
    },
    !!user.value,
  )
  deleting.value = 'no'
  deleteOpen.value = true
}
/** Saves a backup in its own sheet, then asks about deleting again. */
async function saveBeforeDelete() {
  deleteOpen.value = false
  await backupSheets.value?.save()
  await askDelete()
}
async function deleteEverything() {
  deleting.value = 'now'
  try {
    await deleteAllData(adapters)
  } catch (error) {
    console.warn('Could not delete the data', error)
    deleting.value = 'failed'
  }
}

const open = (url: string) => Utils.openUrl(url)

const DRILL_ROWS = [
  'round-length',
  'weight-misses',
  'own-pace',
  'travel',
  'get-ready',
  'wait',
  'answer-time',
  'note-sounds',
]
const APP_ROWS = ['stored', 'tips', 'tips-again']
const APPEARANCE_ROWS = ['theme', 'paper', 'bar-numbers']
const DATA_ROWS = ['back-up', 'restore', 'reset', 'delete-all']
// as the web's Settings says it
const NOTE = [
  'I made Musical Sight because I couldn’t find an app to import a score, read it, hear it and practise it without features locked behind a subscription or ads popping up.',
  'The features in this app are free, and there are no ads. The only exceptions are the ones that cost money to keep running: servers, accounts and their synced data, and the AI models that turn photos into scores.',
  'Those are free today too, but might become paid in the future. Everything else will always be free.',
  'If Musical Sight has helped you on your musical journey and you are financially secure, you are free to support the project with a small donation.',
]
/** About's rows and the page each opens */
/** About's rows, and the page each opens */
const ABOUT = {
  version: undefined,
  'update-log': 'updates',
  privacy: 'privacy',
  licences: 'licences',
}
const ABOUT_ROWS = Object.keys(ABOUT) as (keyof typeof ABOUT)[]
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="onShown" @navigatedFrom="taskIn = undefined">
    <StackLayout>
      <NavBar back="Profile" @back="goBack(activeTab)" />
      <ScrollView @loaded="scroll = ($event as EventData).object as ScrollView">
        <StackLayout class="settings">
          <ScreenTitle text="Settings" />
          <BackupSheets
            ref="backupSheets"
            v-model:saving="savingBackup"
            @restored="readStored"
          />
          <CalibrateSound v-model:open="calibrating" :output="sound" />
          <SearchField
            v-model="query"
            placeholder="Search settings"
            class="settings-search"
          />
          <ScrollView
            orientation="horizontal"
            scrollBarIndicatorVisible="false"
            class="settings-chips"
          >
            <StackLayout orientation="horizontal">
              <Chip
                label="All"
                :count="count('all')"
                :selected="category === 'all'"
                testID="chip-all"
                class="settings-chip"
                @press="pick('all')"
              />
              <Chip
                v-for="c in CATEGORIES"
                :key="c.id"
                :label="c.label"
                :count="count(c.id)"
                :selected="category === c.id"
                :testID="`chip-${c.id}`"
                :class="['settings-chip', { 'chip-off': count(c.id) === 0 }]"
                @press="pick(c.id)"
              />
            </StackLayout>
          </ScrollView>

          <EmptyState
            v-if="noResults"
            icon="search"
            :title="`No settings match “${query.trim()}”`"
            body="Search looks at every setting’s name, description and options. Try another word, or browse a category."
            action="Clear search"
            class="settings-empty"
            @action="query = ''"
          />
          <template v-else>
            <template v-if="shows('drills')">
              <Label text="Practice & drills" class="group-title" />
              <StackLayout class="group">
                <template v-for="(id, i) in shown(DRILL_ROWS)" :key="id">
                  <SettingsRow
                    v-if="id === 'round-length'"
                    :row="row(id)!"
                    :divider="i > 0"
                    :button="`Round length, ${roundLength}`"
                    @tap="chooseRounds"
                  >
                    <Label :text="String(roundLength)" class="row-value" />
                    <Icon name="chevron-right" :size="16" class="row-chevron" />
                  </SettingsRow>
                  <SettingsRow
                    v-else-if="id === 'weight-misses'"
                    :row="row(id)!"
                    :divider="i > 0"
                  >
                    <Switch
                      v-model="weightMisses"
                      accessibilityLabel="Ask my misses more often"
                    />
                  </SettingsRow>
                  <SettingsRow
                    v-else-if="id === 'own-pace'"
                    :row="row(id)!"
                    :divider="i > 0"
                  >
                    <Switch
                      v-model="ownPace"
                      accessibilityLabel="Answer at your own pace"
                      testID="own-pace"
                    />
                  </SettingsRow>
                  <SettingsRow
                    v-else-if="id === 'get-ready'"
                    :row="row(id)!"
                    :divider="i > 0"
                  >
                    <Switch
                      v-model="getReady"
                      accessibilityLabel="Get ready after a pause"
                      testID="get-ready"
                    />
                  </SettingsRow>
                  <SettingsRow
                    v-else-if="id === 'note-sounds'"
                    :row="row(id)!"
                    :divider="i > 0"
                  >
                    <Switch
                      v-model="noteSounds"
                      accessibilityLabel="Note sounds"
                    />
                  </SettingsRow>
                  <template v-for="speed in SPEEDS" :key="speed.id">
                    <SettingsRow
                      v-if="id === speed.id"
                      :row="row(id)!"
                      :divider="i > 0"
                      :dim="speed.paced && ownPace"
                      :button="`${speed.label}, ${seconds(speeds[speed.key].value)}`"
                      @tap="chooseSeconds(speed)"
                    >
                      <Label
                        :text="`${speeds[speed.key].value} s`"
                        class="row-value"
                      />
                      <Icon
                        name="chevron-right"
                        :size="16"
                        class="row-chevron"
                      />
                    </SettingsRow>
                  </template>
                </template>
              </StackLayout>
            </template>

            <template v-if="shows('sound')">
              <Label text="Sound" class="group-title" />
              <StackLayout class="group">
                <SettingsRow
                  v-if="row('calibrate-sound')"
                  :row="row('calibrate-sound')!"
                >
                  <Label
                    :text="`${sound.delay.value} ms`"
                    class="row-value cal-row-value"
                  />
                  <Button
                    kind="ghost"
                    label="Calibrate"
                    @press="calibrating = true"
                  />
                </SettingsRow>
              </StackLayout>
              <Label
                v-if="!searching"
                text="Adjusts the delay between your sound device and the playhead in the sheet music."
                textWrap="true"
                class="group-note"
              />
            </template>

            <StackLayout v-if="shows('midi')" @loaded="onMidi">
              <MidiSettings :row="row" :searching="searching" />
            </StackLayout>

            <template v-if="shows('appearance')">
              <Label text="Appearance" class="group-title" />
              <StackLayout class="group">
                <template v-for="(id, i) in shown(APPEARANCE_ROWS)" :key="id">
                  <SettingsRow
                    v-if="id === 'theme'"
                    :row="row(id)!"
                    :divider="i > 0"
                    :button="`Theme, ${labelOf(THEMES, theme)}`"
                    @tap="chooseTheme"
                  >
                    <Label :text="labelOf(THEMES, theme)" class="row-value" />
                    <Icon name="chevron-right" :size="16" class="row-chevron" />
                  </SettingsRow>
                  <SettingsRow
                    v-else-if="id === 'paper'"
                    :row="row(id)!"
                    :divider="i > 0"
                    :button="`Music in dark mode, ${labelOf(PAPERS, whitePaper)}`"
                    @tap="choosePaper"
                  >
                    <Label
                      :text="labelOf(PAPERS, whitePaper)"
                      class="row-value"
                    />
                    <Icon name="chevron-right" :size="16" class="row-chevron" />
                  </SettingsRow>
                  <SettingsRow
                    v-else
                    :row="row(id)!"
                    :divider="i > 0"
                    :button="`Measure numbers, ${labelOf(BAR_NUMBERS, barNumbers)}`"
                    @tap="chooseBarNumbers"
                  >
                    <Label
                      :text="labelOf(BAR_NUMBERS, barNumbers)"
                      class="row-value"
                    />
                    <Icon name="chevron-right" :size="16" class="row-chevron" />
                  </SettingsRow>
                </template>
              </StackLayout>
              <Label
                v-if="!searching"
                text="System follows your device’s light or dark setting. With White paper, all notation stays black on white, like printed music."
                textWrap="true"
                class="group-note"
              />
            </template>

            <template v-if="shows('app')">
              <Label
                v-if="shown([...APP_ROWS, ...DATA_ROWS]).length > 0"
                text="App"
                class="group-title"
              />
              <StackLayout
                v-if="shown([...APP_ROWS, ...DATA_ROWS]).length > 0"
                class="group"
              >
                <SettingsRow v-if="row('stored')" :row="row('stored')!">
                  <Label :text="stored" class="row-value row-ink" />
                </SettingsRow>
                <SettingsRow
                  v-if="row('tips')"
                  :row="row('tips')!"
                  :divider="!!row('stored')"
                >
                  <Switch
                    v-model="tipsAndGuides"
                    accessibilityLabel="Tips and guides"
                  />
                </SettingsRow>
                <SettingsRow
                  v-if="row('tips-again')"
                  :row="row('tips-again')!"
                  :divider="!!row('stored') || !!row('tips')"
                  :dim="!tipsAndGuides"
                >
                  <Button
                    kind="ghost"
                    label="Show again"
                    :disabled="!tipsAndGuides || !seenGuides"
                    @press="resetGuides(preferences)"
                  />
                </SettingsRow>
                <SettingsRow
                  v-for="(id, i) in shown(DATA_ROWS)"
                  :key="id"
                  :row="row(id)!"
                  :divider="i > 0 || shown(APP_ROWS).length > 0"
                >
                  <Button
                    v-if="id === 'back-up'"
                    kind="ghost"
                    label="Save backup…"
                    :loading="savingBackup"
                    @press="backupSheets?.save()"
                  />
                  <Button
                    v-else-if="id === 'restore'"
                    kind="ghost"
                    label="Choose a file…"
                    @press="backupSheets?.choose()"
                  />
                  <Button
                    v-else
                    kind="ghost"
                    :label="id === 'reset' ? 'Reset…' : 'Delete…'"
                    class="reset-button"
                    @press="id === 'reset' ? reset() : askDelete()"
                  />
                </SettingsRow>
              </StackLayout>
            </template>

            <template v-if="shows('about')">
              <Label text="About" class="group-title" />
              <StackLayout class="group">
                <template v-for="(id, i) in shown(ABOUT_ROWS)" :key="id">
                  <SettingsRow
                    :row="row(id)!"
                    :divider="i > 0"
                    :described="id === 'version'"
                    :button="ABOUT[id] && row(id)!.label"
                    @tap="openPage(ABOUT[id]!, activeTab)"
                  >
                    <Icon
                      v-if="ABOUT[id]"
                      name="chevron-right"
                      :size="16"
                      class="row-chevron"
                    />
                  </SettingsRow>
                </template>
              </StackLayout>
            </template>

            <template v-if="shows('about') && row('notice')">
              <Label text="A note from the developer" class="group-title" />
              <StackLayout class="group settings-note">
                <Label
                  v-for="text in NOTE"
                  :key="text"
                  :text="text"
                  textWrap="true"
                  class="settings-note-text"
                />
                <Image
                  src="~/assets/buy-me-a-coffee.webp"
                  width="217"
                  height="60"
                  horizontalAlignment="left"
                  accessible="true"
                  accessibilityRole="link"
                  accessibilityLabel="Buy me a coffee"
                  @tap="open('https://www.buymeacoffee.com/meteorain')"
                />
              </StackLayout>
            </template>

            <template v-if="DEVELOPMENT_TOOLS && shows('developer')">
              <Label text="Developer" class="group-title" />
              <StackLayout class="group">
                <SettingsRow
                  :row="row('developer-pages')!"
                  button="Developer pages"
                  @tap="openPage('developer', activeTab)"
                >
                  <Icon name="chevron-right" :size="16" class="row-chevron" />
                </SettingsRow>
              </StackLayout>
              <Label
                v-if="!searching"
                text="Only in developer builds: UI kit and notation proof."
                textWrap="true"
                class="group-note"
              />
            </template>
          </template>
        </StackLayout>
      </ScrollView>
      <BottomSheet v-model:open="deleteOpen" title="Delete local data?">
        <StackLayout>
          <Label :text="deleteLine" textWrap="true" class="delete-line" />
          <Label
            v-if="deleting === 'failed'"
            text="Not everything could be deleted. Try again."
            textWrap="true"
            class="delete-line delete-failed"
          />
          <Button
            kind="warn"
            label="Delete local data"
            :loading="deleting === 'now'"
            class="delete-action"
            @press="deleteEverything"
          />
          <Button
            kind="ghost"
            label="Save backup…"
            :disabled="deleting === 'now'"
            class="delete-cancel"
            @press="saveBeforeDelete"
          />
          <Button
            kind="ghost"
            label="Cancel"
            :disabled="deleting === 'now'"
            class="delete-cancel"
            @press="deleteOpen = false"
          />
        </StackLayout>
      </BottomSheet>
    </StackLayout>
  </Page>
</template>

<style>
.settings {
  padding: 8 16 32 16;
}
.settings-search {
  margin-top: 12;
}
.settings-chips {
  margin: 12 -16 0 0;
}
.settings-chip {
  margin-right: 6;
}
.chip-off {
  opacity: 0.4;
}
.settings-empty {
  margin-top: 42;
}
.group-title {
  margin: 26 16 10 16;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.group {
  padding: 0 16;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.row-value {
  margin-left: 12;
  font-size: 16;
  color: var(--ink-2);
  vertical-align: center;
}

.cal-row-value {
  margin-right: 12;
}
.row-ink {
  color: var(--ink);
}
.row-chevron {
  margin-left: 4;
  color: var(--ink-2);
  vertical-align: center;
}
.reset-button .btn-label {
  color: var(--warn);
}
.delete-line {
  margin-bottom: 12;
  font-size: 15;
  color: var(--ink-2);
}
.delete-failed {
  font-family: Figtree-SemiBold;
  color: var(--warn);
}
.delete-action {
  margin-top: 8;
}
.delete-cancel {
  margin-top: 8;
}
.settings-note {
  padding: 16;
}
.settings-note-text {
  margin-bottom: 12;
  font-size: 15;
  line-height: 4;
  color: var(--ink);
}
.group-note {
  margin: 6 16 0 16;
  font-size: 13;
  color: var(--ink-2);
}
</style>
