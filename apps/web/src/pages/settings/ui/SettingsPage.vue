<script setup lang="ts">
// Settings: only what changes something real (PRODUCT.md): drill rounds and
// how fast the note drills go, note sounds, the MIDI keyboard, appearance,
// the app on this device and what version it is. Every change is saved
// through the Preferences port as it is made. A category control picks
// what the column shows (All, or one of six categories, plus Developer in
// DEVELOPMENT_TOOLS builds, which opens the developer pages): a 200px index
// beside the content on the full sidebar, a row of chips under the search
// narrower. One search looks through every setting's label, help line and
// option labels; typing selects All, and clearing returns to the category
// picked before. On phone Settings sits under a back link to Profile.
// The address names the picked category (/settings#sound).
// About › Update log, Privacy and Open-source licences (child routes) show in the content
// column from the rail width, and in place of the whole page on phone.
import {
  computed,
  nextTick,
  onMounted,
  provide,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import {
  PREFERENCE_RANGES,
  searchSettings,
  updateLine,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useAppUpdate } from '@/shared/lib/app-updates'
import { developmentTools } from '@/shared/lib/development-tools'
import { installed, installPrompt } from '@/shared/lib/install-prompt'
import { useOnPhone } from '@/shared/lib/on-phone'
import { usePreference } from '@/shared/lib/preferences'
import { cn } from '@/shared/lib/utils'
import { Chip } from '@/shared/ui/chip'
import { EmptyState } from '@/shared/ui/empty-state'
import { Icon, type IconName } from '@/shared/ui/icon'
import { SearchField } from '@/shared/ui/search-field'
import { Switch } from '@/shared/ui/switch'
import {
  CATEGORIES,
  MATCH_THEME_LINE,
  SETTINGS,
  serviceWorker,
  settingsView,
  type CategoryId,
} from '../model/settings'
import { loadLicences } from '../model/licences'
import AppSettings from './AppSettings.vue'
import MidiSettings from './MidiSettings.vue'
import SettingChoice from './SettingChoice.vue'
import SettingNumber from './SettingNumber.vue'
import SettingsGroup from './SettingsGroup.vue'
import SettingsRow from './SettingsRow.vue'

const onPhone = useOnPhone()
const roundLength = usePreference('roundLength')
const barNumbers = usePreference('barNumbers')
const weightMisses = usePreference('weightMisses')
const ownPace = usePreference('ownPace')
const travel = usePreference('noteTravelSeconds')
const getReady = usePreference('leadInAfterPause')
const wait = usePreference('noteWaitSeconds')
const answerTime = usePreference('noteAnswerSeconds')
const theme = usePreference('theme')
const whitePaper = usePreference('whitePaper')
const noteSounds = usePreference('noteSounds')

const { account, systemParts } = useAdapters()
const signedIn = !!account?.user()
const route = useRoute()
const router = useRouter()
/** a page of About */
const subpage = computed(() => route.matched.length > 1)

// search finds Open-source licences by any part's name too
const partNames = ref<string[]>([])
onMounted(async () => {
  try {
    const [parts, carried] = await Promise.all([
      loadLicences(),
      systemParts?.(),
    ])
    partNames.value = [
      ...parts.flatMap((p) => [p.name, ...p.keywords]),
      ...(carried ?? []).map((p) => p.name),
    ]
  } catch {
    // the licences page says the list couldn't be loaded
  }
})

// written at release; missing in development
const { state: update } = useAppUpdate()
const version = ref<{ version: string }>()
onMounted(async () => {
  try {
    const res = await fetch('/version.json')
    if (res.ok) version.value = await res.json()
  } catch {
    // offline before the first visit cached it: About shows no number
  }
})

// the rows this device shows, with the text they show now
const settings = computed(() =>
  SETTINGS.flatMap((s) => {
    if (s.id === 'install' && !installPrompt.value && !installed.value)
      return []
    if (s.id === 'offline' && !serviceWorker) return []
    // rows of the phone app, which keeps Maestro on the device
    if (s.id.startsWith('maestro-')) return []
    if (s.id === 'version') {
      const v = version.value
      return [v ? { ...s, help: `This is version ${v.version}` } : s]
    }
    if (s.id === 'updates')
      return update.value ? [{ ...s, help: updateLine(update.value) }] : []
    if (s.id === 'stored' && signedIn)
      return [{ ...s, help: 'Your online account keeps a copy too.' }]
    if (s.id === 'delete-all' && signedIn)
      return [{ ...s, help: `${s.help} Your online account keeps its copy.` }]
    if (s.id === 'licences')
      return [{ ...s, keywords: [...(s.keywords ?? []), ...partNames.value] }]
    if (s.id === 'paper' && !whitePaper.value)
      return [{ ...s, help: MATCH_THEME_LINE }]
    return [s]
  }),
)

type Pick = 'all' | CategoryId
const INDEX: { id: Pick; label: string; icon: IconName }[] = [
  { id: 'all', label: 'All', icon: 'list' },
  ...CATEGORIES,
]
const category = ref<Pick>('all')
const query = ref('')
// the category to return to when the search is cleared
let before: Pick = 'all'
watch(query, (q, old) => {
  // searching leaves a page of About for the results
  if (q.trim() && subpage.value) router.replace('/settings#about')
  if (q.trim() && !old.trim()) {
    before = category.value
    category.value = 'all'
  } else if (!q.trim() && old.trim()) category.value = before
})
const search = computed(() =>
  query.value.trim() ? searchSettings(settings.value, query.value) : undefined,
)
const noResults = computed(() => search.value?.matches.size === 0)
// a narrowed search whose category loses every match widens to All
watch(search, (s) => {
  if (s && category.value !== 'all' && !s.counts[category.value])
    category.value = 'all'
})

// they belong to About: back from them shows About
watch(
  subpage,
  (on) => {
    if (!on) return
    before = 'about'
    query.value = ''
    category.value = 'about'
  },
  { immediate: true },
)

// the address names the picked category (/settings#about), so it can be shared
watch(
  [() => route.hash, subpage],
  ([hash, on]) => {
    // leaving for another page also drops the hash
    if (on || query.value.trim() || route.path !== '/settings') return
    category.value = CATEGORIES.find((c) => `#${c.id}` === hash)?.id ?? 'all'
  },
  { immediate: true },
)

function pick(id: Pick) {
  const to = { path: '/settings', hash: id === 'all' ? '' : `#${id}` }
  if (subpage.value) router.push(to)
  // narrowing a search lasts as long as the search
  else if (!search.value || noResults.value) router.replace(to)
  // with no results the control browses: the search makes way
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
const resultLine = computed(() => {
  const s = search.value
  if (!s || s.matches.size === 0) return ''
  const shown = (
    category.value === 'all'
      ? CATEGORIES.filter((c) => s.counts[c.id])
      : CATEGORIES.filter((c) => c.id === category.value)
  ).map((c) => ({ label: c.label, n: s.counts[c.id]! }))
  const n = shown.reduce((sum, c) => sum + c.n, 0)
  const results = `${n} ${n === 1 ? 'result' : 'results'}`
  return shown.length === 1
    ? `${results} in ${shown[0]!.label}`
    : `${results} in ${shown.length} categories`
})

provide(settingsView, {
  searching: () => !!search.value,
  row(id) {
    const s = settings.value.find((r) => r.id === id)
    if (!s) return undefined
    if (!search.value) return { label: s.label, help: s.help }
    if (!search.value.matches.has(id)) return undefined
    return {
      label: s.label,
      help: s.help,
      highlight: search.value.matches.get(id),
    }
  },
  shows: (id) =>
    (category.value === 'all' || category.value === id) &&
    (!search.value || noResults.value || !!search.value.counts[id]),
})

// a chip's 44px tap area on touch (measured from inside its 1px border),
// meeting its neighbours'
const CHIP_TOUCH =
  'relative pointer-coarse:after:absolute pointer-coarse:after:inset-[-5px_-4px]'

// on phone the chip row scrolls sideways: keep the picked chip in view
const chips = useTemplateRef('chips')
watch(category, async () => {
  await nextTick()
  chips.value
    ?.querySelector('[aria-pressed="true"]')
    ?.scrollIntoView({ block: 'nearest', inline: 'center' })
})

const THEMES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]
const PAPERS = [
  { value: 'white', label: 'White paper' },
  { value: 'match', label: 'Match theme' },
]
const themeChoice = computed({
  get: () => theme.value as string,
  set: (v) => (theme.value = v === 'light' || v === 'dark' ? v : 'system'),
})
const BAR_NUMBERS = [
  { value: 'lines', label: 'Each line' },
  { value: 'every', label: 'Every measure' },
]
const barNumbersChoice = computed({
  get: () => barNumbers.value as string,
  set: (v) => (barNumbers.value = v === 'every' ? 'every' : 'lines'),
})
const paper = computed({
  get: () => (whitePaper.value ? 'white' : 'match'),
  set: (v) => (whitePaper.value = v === 'white'),
})
</script>

<template>
  <div class="pb-4">
    <!-- phone: Settings is reached from Profile -->
    <RouterLink
      v-if="onPhone && !subpage"
      to="/profile"
      class="-ml-2 flex h-11 w-fit items-center gap-0.5 rounded-control pr-2 text-[17px] text-accent"
    >
      <Icon name="chevron-left" :size="22" />Profile
    </RouterLink>
    <!-- phone: a page of About takes the whole page -->
    <div :class="subpage && 'hidden @rail/shell:block'">
      <h1 class="text-display">Settings</h1>
      <p class="mt-2 hidden text-body text-ink-2 @rail/shell:block">
        Changes are saved on this device as you make them
      </p>
    </div>

    <!-- the search sits on top of the categories: the chips below it on
         phone and tablet, the index column on the full sidebar width -->
    <div
      class="mt-3 grid grid-cols-[minmax(0,1fr)] [grid-template-areas:'search'_'chips'_'content'] @rail/shell:mt-[11px] @sidebar/shell:mt-[21px] @sidebar/shell:grid-cols-[200px_minmax(0,660px)] @sidebar/shell:grid-rows-[auto_1fr] @sidebar/shell:gap-x-10 @sidebar/shell:[grid-template-areas:'search_content'_'index_content']"
    >
      <div
        :class="['[grid-area:search]', subpage && 'hidden @rail/shell:block']"
      >
        <SearchField
          v-model="query"
          placeholder="Search settings"
          :no-matches="noResults"
        />
      </div>
      <nav
        ref="chips"
        aria-label="Settings categories"
        :class="
          cn(
            '-mr-4 mt-3 flex [grid-area:chips] gap-1.5 overflow-x-auto pr-4 [scrollbar-width:none] @rail/shell:mr-0 @rail/shell:mt-[17px] @rail/shell:pr-0 @sidebar/shell:hidden',
            // on touch the row grows 4px each way, inside the same spacing,
            // so the chips' 44px tap areas aren't clipped by its scrolling
            'pointer-coarse:-mb-1 pointer-coarse:mt-2 pointer-coarse:py-1 pointer-coarse:@rail/shell:mt-[13px]',
            subpage && 'hidden @rail/shell:flex',
          )
        "
      >
        <Chip
          label="All"
          :class="CHIP_TOUCH"
          :count="count('all')"
          :selected="category === 'all'"
          @click="pick('all')"
        />
        <Chip
          v-for="c in CATEGORIES"
          :key="c.id"
          :label="c.label"
          :class="CHIP_TOUCH"
          :icon="c.id === 'developer' ? c.icon : undefined"
          :count="count(c.id)"
          :selected="category === c.id"
          :disabled="count(c.id) === 0"
          @click="pick(c.id)"
        />
      </nav>

      <nav
        aria-label="Settings categories"
        class="mt-3 hidden flex-col gap-0.5 self-start [grid-area:index] @sidebar/shell:sticky @sidebar/shell:top-0 @sidebar/shell:flex"
      >
        <template v-for="c in INDEX" :key="c.id">
          <button
            type="button"
            :aria-current="category === c.id ? 'true' : undefined"
            :disabled="count(c.id) === 0"
            class="group flex h-[38px] items-center gap-3 rounded-control border border-transparent px-2.5 text-left text-body font-medium text-ink-2 transition-[color,background-color] duration-150 disabled:opacity-40 enabled:pointer-fine:hover:bg-accent-soft enabled:pointer-fine:hover:text-ink aria-[current]:border-hair aria-[current]:bg-card aria-[current]:text-ink"
            @click="pick(c.id)"
          >
            <Icon
              :name="c.icon"
              :size="18"
              class="group-aria-[current]:text-accent"
            />
            <span class="flex-1">{{ c.label }}</span>
            <span
              v-if="count(c.id) !== undefined"
              class="text-meta group-aria-[current]:font-semibold group-aria-[current]:text-accent"
              >{{ count(c.id) }}</span
            >
          </button>
          <!-- hairlines under All and, in developer builds, above Developer -->
          <div
            v-if="c.id === 'all' || (c.id === 'about' && developmentTools)"
            class="px-2.5 py-1"
          >
            <div class="h-px bg-hair" />
          </div>
        </template>
        <p v-if="version" class="mt-5 ml-2.5 text-meta text-ink-2">
          Version {{ version.version }}
        </p>
      </nav>

      <RouterView
        v-if="subpage"
        class="[grid-area:content] @rail/shell:mt-[26px] @sidebar/shell:mt-0"
      />
      <div
        v-else
        class="mt-5 [grid-area:content] @rail/shell:mt-[26px] @sidebar/shell:mt-0"
      >
        <p
          v-if="resultLine"
          role="status"
          class="mb-3.5 hidden text-meta font-medium text-ink-2 @rail/shell:block"
        >
          {{ resultLine }}
        </p>
        <EmptyState
          v-if="noResults"
          icon="search"
          :title="`No settings match “${query.trim()}”`"
          action="Clear search"
          class="pt-[42px] @rail/shell:pt-[60px] @sidebar/shell:pt-[90px]"
          @action="query = ''"
        >
          <template #body>
            Search looks at every setting’s name, description and options. Try
            another word, or
            <span class="@rail/shell:hidden">browse a category.</span>
            <span class="hidden @rail/shell:inline @sidebar/shell:hidden"
              >pick a category above.</span
            >
            <span class="hidden @sidebar/shell:inline"
              >pick a category on the left.</span
            >
          </template>
        </EmptyState>
        <div v-else class="flex flex-col gap-[26px] @rail/shell:gap-7">
          <SettingsGroup id="drills" title="Practice & drills">
            <SettingsRow id="round-length">
              <SettingNumber
                v-model="roundLength"
                label="Round length"
                v-bind="PREFERENCE_RANGES.roundLength"
                :step="5"
              />
            </SettingsRow>
            <SettingsRow id="weight-misses">
              <Switch
                v-model="weightMisses"
                aria-label="Ask my misses more often"
              />
            </SettingsRow>
            <SettingsRow id="own-pace">
              <Switch v-model="ownPace" aria-label="Answer at your own pace" />
            </SettingsRow>
            <SettingsRow id="travel">
              <SettingNumber
                v-model="travel"
                label="Note travel time"
                unit="s"
                v-bind="PREFERENCE_RANGES.noteTravelSeconds"
              />
            </SettingsRow>
            <SettingsRow id="get-ready">
              <Switch v-model="getReady" aria-label="Get ready after a pause" />
            </SettingsRow>
            <SettingsRow id="wait" :dim="ownPace">
              <SettingNumber
                v-model="wait"
                label="Wait between notes"
                unit="s"
                v-bind="PREFERENCE_RANGES.noteWaitSeconds"
                :disabled="ownPace"
              />
            </SettingsRow>
            <SettingsRow id="answer-time" :dim="ownPace">
              <SettingNumber
                v-model="answerTime"
                label="Time to answer"
                unit="s"
                v-bind="PREFERENCE_RANGES.noteAnswerSeconds"
                :disabled="ownPace"
              />
            </SettingsRow>
          </SettingsGroup>

          <SettingsGroup id="sound" title="Sound">
            <SettingsRow id="note-sounds">
              <Switch v-model="noteSounds" aria-label="Note sounds" />
            </SettingsRow>
          </SettingsGroup>

          <MidiSettings />

          <SettingsGroup
            id="appearance"
            title="Appearance"
            phone-note="System follows your device’s light or dark setting. With White paper, all notation stays black on white, like printed music."
          >
            <SettingsRow id="theme">
              <SettingChoice
                v-model="themeChoice"
                label="Theme"
                :items="THEMES"
              />
            </SettingsRow>
            <SettingsRow id="paper">
              <SettingChoice
                v-model="paper"
                label="Music in dark mode"
                :items="PAPERS"
              />
            </SettingsRow>
            <SettingsRow id="bar-numbers">
              <SettingChoice
                v-model="barNumbersChoice"
                label="Measure numbers"
                :items="BAR_NUMBERS"
              />
            </SettingsRow>
          </SettingsGroup>

          <AppSettings />

          <SettingsGroup
            v-if="developmentTools"
            id="developer"
            title="Developer"
            note="Only in developer builds."
            phone-note="Only in developer builds: UI kit, engine and device view."
          >
            <SettingsRow id="developer-pages" to="/dev">
              <Icon name="chevron-right" :size="16" class="text-ink-2" />
            </SettingsRow>
          </SettingsGroup>
        </div>
      </div>
    </div>
  </div>
</template>
