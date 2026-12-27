<script setup lang="ts">
// The phone shell: one Frame per tab, so each tab keeps its own back stack,
// above the tab bar. Hidden tabs stay alive and keep their place. While the
// keyboard is up the tab bar steps aside, as on web: the page then pads
// itself above the keyboard on its own (the bar pads for it too, so with the
// bar in place a page lost the keyboard's height twice).
import { watch } from 'nativescript-vue'
import { cleanUpDeleted } from '@piano-staff/core'
import { activeTab, fullScreen, registerPages } from '@/shared/lib/navigation'
import { keyboardUp, watchKeyboard } from '@/shared/lib/keyboard'
import { usePreference } from '@/shared/lib/preferences'
import { AppTabBar, TABS, type Tab } from '@/widgets/app-nav'
import { SignInSheet } from '@/features/account'
import { StageToast } from '@/features/move-stage'
import { NewCollection } from '@/features/collections'
import { ExportSheet } from '@/features/export-pieces'
import { usePickUpReading } from '@/features/import-score'
import { startSync } from '@/features/sync'
import { useAdapters } from '@/shared/adapters'
import { CheatSheetPage } from '@/pages/cheat-sheet'
import { CollectionsPage } from '@/pages/collections'
import { DeveloperPage } from '@/pages/developer'
import { ExercisesPage } from '@/pages/exercises'
import { FlashCardsPage } from '@/pages/flash-cards'
import { GamePage } from '@/pages/game'
import { LibraryPage } from '@/pages/library'
import { EditorPage } from '@/pages/editor'
import { PracticePage } from '@/pages/practice'
import { ProfilePage } from '@/pages/profile'
import { ProgressPage } from '@/pages/progress'
import { ResultsPage } from '@/pages/results'
import {
  LicencesPage,
  PrivacyPage,
  SettingsPage,
  UpdateLogPage,
} from '@/pages/settings'
import { SharedPage } from '@/pages/shared'
import { UiKitPage } from '@/pages/ui-kit'
import type { ScriptRunner } from '@piano-staff/platform-native'
import NotationProofPage from './dev/NotationProofPage.vue'
import { notationView } from './adapters'
import { useStepMessages } from './step-messages'
import { applyTheme } from './theme'

// light, dark or the device's, as chosen in Settings
watch(usePreference('theme'), applyTheme, { immediate: true })

// pages opened by name: practice opens over Library or a collection; a
// collection (the Library page over its pieces) over Collections; a drill
// and its results, flash cards and cheat sheets over Exercises
registerPages({
  profile: ProfilePage,
  settings: SettingsPage,
  licences: LicencesPage,
  privacy: PrivacyPage,
  updates: UpdateLogPage,
  practice: PracticePage,
  editor: EditorPage,
  collection: LibraryPage,
  shared: SharedPage,
  game: GamePage,
  'flash-cards': FlashCardsPage,
  'cheat-sheet': CheatSheetPage,
  results: ResultsPage,
})
// developer pages, reached from Settings › Developer
if (__DEVELOPMENT_TOOLS__)
  registerPages({
    developer: DeveloperPage,
    'ui-kit': UiKitPage,
    'dev-notation': NotationProofPage,
  })

const ROOT_PAGES = {
  library: LibraryPage,
  exercises: ExercisesPage,
  progress: ProgressPage,
  collections: CollectionsPage,
}
const attachNotation = (e: { object: ScriptRunner }) =>
  notationView.attach(e.object)
// cleaning up after pieces deleted earlier, or before the app was closed while
// it offered Undo, waits until start-up is over
const CLEAN_UP_AFTER_MS = 5000
const adapters = useAdapters()
setTimeout(
  () =>
    cleanUpDeleted(adapters).catch((error: unknown) =>
      console.warn('Could not clean up after deleting', error),
    ),
  CLEAN_UP_AFTER_MS,
)
const select = (id: Tab['id']) => (activeTab.value = id)
// a reading kept on the device carries on by itself, whichever tab is open
usePickUpReading()
startSync(adapters)
// completed steps of First steps say so
const deciding = useStepMessages()
</script>

<template>
  <GridLayout rows="*, auto" class="shell" @loaded="watchKeyboard">
    <!-- engraves notation for the native adapters (app/adapters.ts) -->
    <AWebView
      row="0"
      width="1"
      height="1"
      opacity="0"
      isUserInteractionEnabled="false"
      accessibilityHidden="true"
      src="~/assets/score-webview/index.html"
      @loadFinished="attachNotation"
    />
    <Frame
      v-for="tab in TABS"
      :id="tab.id"
      :key="tab.id"
      row="0"
      :visibility="tab.id === activeTab ? 'visible' : 'collapse'"
    >
      <component :is="ROOT_PAGES[tab.id]" />
    </Frame>
    <!-- drills and their results take the whole screen -->
    <AppTabBar
      :visibility="fullScreen || keyboardUp ? 'collapse' : 'visible'"
      row="1"
      :active="activeTab as Tab['id']"
      @select="select"
    />
    <!-- the New collection sheet, opened from any tab -->
    <NewCollection row="0" />
    <!-- the export sheet, which goes on exporting several pieces closed -->
    <ExportSheet row="0" />
    <!-- signing in, asked for from Profile or an import -->
    <SignInSheet row="0" />
    <!-- moves, deletions and completed steps say so here, over every page -->
    <StageToast
      row="0"
      :wait="deciding"
      :below="fullScreen"
    />
  </GridLayout>
</template>
