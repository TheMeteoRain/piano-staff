<script setup lang="ts">
// Profile on the phone, reached from the Library: the local profile (a name
// and its initials, or the generic person avatar) through the Preferences
// port, practice over the last 14 days from drill results and pieces'
// practice records (time, the current streak and drill rounds, as the web
// phone layout keeps them), a link to Progress, and the row to Settings.
// The name is edited in the platform's own prompt.
import { Dialogs } from '@nativescript/core'
import { computed, ref } from 'nativescript-vue'
import {
  initials,
  practiceDays,
  practiceTimeLabel,
  streakLabel,
  type DrillResult,
  type PracticeRecord,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import {
  activeTab,
  backToRoot,
  goBack,
  openPage,
} from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { Avatar } from '@/shared/ui/avatar'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { NavBar } from '@/shared/ui/nav-bar'
import { Panel } from '@/shared/ui/panel'

const { drillResults, practice } = useAdapters()
const name = usePreference('profileName')
const results = ref<DrillResult[]>([])
const records = ref<PracticeRecord[]>([])
async function shown() {
  ;[results.value, records.value] = await Promise.all([
    drillResults.list(),
    practice.list(),
  ])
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

// Progress is a tab: it shows there, and Profile leaves the Library's stack
function openProgress() {
  backToRoot('library')
  activeTab.value = 'progress'
}

async function edit() {
  const answer = await Dialogs.prompt({
    title: 'Edit profile',
    message: 'Your name, kept on this device only.',
    defaultText: name.value,
    okButtonText: 'Save',
    cancelButtonText: 'Cancel',
  })
  if (answer.result) name.value = answer.text.trim().slice(0, 40)
}
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="shown">
    <StackLayout>
      <NavBar back="Library" @back="goBack('library')" />
      <ScrollView>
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
              <Label text="Profile on this device" class="profile-sub" />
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

          <Label text="On this device" class="section-title device-title" />
          <Panel class="profile-rows">
            <GridLayout
              columns="*, auto"
              class="profile-row"
              accessible="true"
              accessibilityRole="button"
              accessibilityLabel="Settings"
              @tap="openPage('settings', 'library')"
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
        </StackLayout>
      </ScrollView>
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
.profile-sub {
  margin-top: 6;
  font-size: 15;
  color: var(--ink-2);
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
.device-title {
  margin-top: 26;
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
  margin-top: 12;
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
