<script setup lang="ts">
// Profile on the phone, reached from the Library: the local profile (a name
// and its initials, or the generic person avatar) through the Preferences
// port, practice over the last 14 days from drill results and pieces'
// practice records (time, the current streak and drill rounds, as the web
// phone layout keeps them), a link to Progress, the row to Settings, the
// account, and First steps.
// The name is edited in a sheet; signed in, the account's email is under it.
import type { EventData, ScrollView, View } from '@nativescript/core'
import { computed, ref, watch } from 'nativescript-vue'
import {
  initials,
  practiceDays,
  practiceTimeLabel,
  renameProfile,
  streakLabel,
  type DrillResult,
  type Kept,
  type PracticeRecord,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useAccountUser } from '@/shared/lib/account'
import { TABS } from '@/widgets/app-nav'
import { profileShown, tried } from '@/shared/lib/first-steps'
import { libraryChanges } from '@/shared/lib/library-changes'
import {
  activeTab,
  fullScreen,
  goBack,
  openPage,
  showTab,
} from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { Avatar } from '@/shared/ui/avatar'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { NavBar } from '@/shared/ui/nav-bar'
import { Panel } from '@/shared/ui/panel'
import AccountSection from './AccountSection.vue'
import { AccountField, signInHere } from '@/features/account'
import FirstSteps from './FirstSteps.vue'

const { collections, drillResults, midi, practice, preferences, scores } =
  useAdapters()
const user = useAccountUser()
const name = usePreference('profileName')
const results = ref<DrillResult[]>([])
const records = ref<PracticeRecord[]>([])
const kept = ref<Kept>()
async function read() {
  const [pieces, all] = await Promise.all([
    scores.list(),
    collections.list(),
    drillResults.list().then((now) => (results.value = now)),
    practice.list().then((now) => (records.value = now)),
  ])
  kept.value = {
    pieces,
    records: records.value,
    results: results.value,
    collections: all,
    settings: tried.has('settings'),
    midi: midi.supported ? tried.has('midi') : undefined,
    signedIn: !!user.value,
  }
}
function shown() {
  profileShown.value = true
  fullScreen.value = false
  void read()
}
// what other tabs changed while Profile stayed open
watch([activeTab, libraryChanges, user], () => profileShown.value && void read())

let scroll: ScrollView | undefined
/** Brings a group of First steps into view, a little below the top. */
function bring(group: View) {
  const at = scroll && group.getLocationRelativeTo(scroll)
  if (at)
    scroll!.scrollToVerticalOffset(scroll!.verticalOffset + at.y - 80, true)
}

const days = computed(() => practiceDays(results.value, records.value))
const stats = computed(() => {
  const practised = days.value.filter((d) => d.ms > 0)
  return [
    {
      label: 'Practised',
      value: practiceTimeLabel(practised.reduce((s, d) => s + d.ms, 0)),
    },
    { label: 'Streak', value: streakLabel(days.value) },
    {
      label: 'Rounds',
      value: String(practised.reduce((s, d) => s + d.rounds, 0)),
    },
  ]
})

// the place Profile was opened from
const from = TABS.find((t) => t.id === activeTab.value)!.label
// Progress is a tab: it shows there, and Profile closes
function openProgress() {
  showTab('progress')
}

const editing = ref(false)
const draft = ref('')
function edit() {
  draft.value = name.value
  editing.value = true
}
function save() {
  const next = draft.value.trim()
  if (next !== name.value) renameProfile(preferences, next)
  editing.value = false
}
</script>

<template>
  <Page
    actionBarHidden="true"
    @navigatedTo="shown"
    @navigatedFrom="profileShown = false"
  >
    <StackLayout>
      <NavBar :back="from" @back="goBack(activeTab)" />
      <ScrollView @loaded="scroll = ($event as EventData).object as ScrollView">
        <StackLayout class="profile">
          <GridLayout columns="auto, *, auto" class="profile-head">
            <Avatar
              col="0"
              :initials="initials(name) || undefined"
              size="L"
              verticalAlignment="center"
            />
            <StackLayout col="1" class="profile-title">
              <Label :text="name || 'Profile'" class="display" />
              <Label
                v-if="user"
                :text="user.email"
                textWrap="true"
                class="profile-email"
              />
            </StackLayout>
            <Button
              col="2"
              kind="icon"
              icon="pencil"
              label="Edit profile"
              verticalAlignment="center"
              @press="edit"
            />
          </GridLayout>

          <GridLayout columns="auto, auto, *, auto" class="profile-section">
            <Label col="0" text="Practice" class="section-title" />
            <Label
              col="1"
              text="last 14 days"
              class="section-aside profile-aside"
            />
            <StackLayout
              col="3"
              orientation="horizontal"
              class="section-link"
              accessible="true"
              accessibilityRole="link"
              accessibilityLabel="Progress"
              @tap="openProgress"
            >
              <Label text="Progress" class="section-link-text" />
              <Icon name="chevron-right" :size="16" class="section-link-icon" />
            </StackLayout>
          </GridLayout>
          <Panel class="profile-stats">
            <GridLayout columns="*, *, *">
              <StackLayout
                v-for="(s, i) in stats"
                :key="s.label"
                :col="i"
                :class="['stat', { 'stat-divider': i > 0 }]"
                accessible="true"
                :accessibilityLabel="`${s.label}: ${s.value}`"
              >
                <Label :text="s.label" class="stat-label" />
                <Label :text="s.value" class="stat-value" />
              </StackLayout>
            </GridLayout>
          </Panel>

          <Panel class="profile-rows">
            <GridLayout
              columns="*, auto"
              class="profile-row"
              accessible="true"
              accessibilityRole="button"
              accessibilityLabel="Settings"
              @tap="openPage('settings', activeTab)"
            >
              <StackLayout col="0" verticalAlignment="center">
                <Label text="Settings" class="profile-row-label" />
                <Label
                  text="Practice, sound, MIDI keyboard and appearance"
                  textWrap="true"
                  class="profile-row-meta"
                />
              </StackLayout>
              <Icon col="1" name="chevron-right" :size="18" class="row-icon" />
            </GridLayout>
          </Panel>

          <AccountSection />

          <!-- last, as it grows and shrinks: what is above stays in reach -->
          <FirstSteps
            v-if="kept"
            :kept="kept"
            @show="bring"
            @sign-in="signInHere()"
          />
        </StackLayout>
      </ScrollView>
      <BottomSheet v-model:open="editing" title="Edit profile">
        <StackLayout>
          <AccountField
            v-model="draft"
            label="Name"
            hint="Your initials show as your avatar."
            first
            :maxLength="40"
            @enter="save"
          />
          <Button label="Save" @press="save" />
          <Button
            kind="ghost"
            label="Cancel"
            class="profile-cancel"
            @press="editing = false"
          />
        </StackLayout>
      </BottomSheet>
    </StackLayout>
  </Page>
</template>

<style>
.profile {
  padding: 8 16 32 16;
}
.profile-title {
  margin-left: 14;
  vertical-align: center;
}
.profile-email {
  margin-top: 8;
  font-size: 15;
  color: var(--ink-2);
}
.profile-cancel {
  margin-top: 8;
}
.profile-section {
  margin-top: 24;
}
.profile .section-title {
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
  vertical-align: bottom;
}
.profile-aside {
  margin-left: 10;
  margin-bottom: 1;
  vertical-align: bottom;
}
.section-link {
  height: 44;
  margin: -14 0 -12 0;
  vertical-align: bottom;
}
.section-link-text {
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink-2);
  vertical-align: center;
}
.section-link-icon {
  margin-left: 2;
  color: var(--ink-2);
  vertical-align: center;
}
.panel.profile-stats {
  margin-top: 12;
  padding: 12 0;
}
.stat {
  padding: 2 12;
}
.stat-divider {
  border-left-width: 1;
  border-color: var(--hair);
}
.stat-label {
  font-size: 13;
  color: var(--ink-2);
}
.stat-value {
  margin-top: 4;
  font-family: Figtree-Bold;
  font-size: 17;
  color: var(--ink);
}
.panel.profile-rows {
  margin-top: 24;
  padding: 0 18;
}
.profile-row {
  min-height: 64;
  padding: 12 0;
}
.profile-row-label {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.profile-row-meta {
  font-size: 13;
  color: var(--ink-2);
}
</style>
