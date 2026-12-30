<script lang="ts">
// the place Profile was opened from, kept while Settings shows
let from = { label: 'Library', to: '/' }
</script>

<script setup lang="ts">
// Profile: the learner's profile (a name and its initials, or the generic
// person avatar; the name syncs with an account) through the Preferences port, practice over
// the last 14 days from drill results and pieces' practice records (time,
// days, the current streak and drill rounds), the first steps, the sync account where there
// is one, installing the app where it can be, and Settings. On phone this
// is also where Settings is reached, under a back link to the place it was
// opened from.
import { computed, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import {
  initials,
  practiceDays,
  practiceTimeLabel,
  renameProfile,
  streakLabel,
  type AccountUser,
  type DrillResult,
  type PracticeRecord,
} from '@piano-staff/core'
import { MAIN_ITEMS } from '@/widgets/app-nav'
import { InstallApp } from '@/features/install-app'
import { useAdapters } from '@/shared/adapters'
import { installable, installed } from '@/shared/lib/install-prompt'
import { libraryChanges } from '@/shared/lib/library-changes'
import { useOnPhone } from '@/shared/lib/on-phone'
import { usePreference } from '@/shared/lib/preferences'
import { Avatar } from '@/shared/ui/avatar'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import AccountSection from './AccountSection.vue'
import FirstSteps from './FirstSteps.vue'

const { account, drillResults, practice, preferences } = useAdapters()
const user = ref<AccountUser | null>(account?.user() ?? null)
onUnmounted(account?.watch((next) => (user.value = next)) ?? (() => {}))
const onPhone = useOnPhone()
// the page before this one, as vue-router keeps it
const before = String(history.state?.back ?? '/')
if (!before.startsWith('/settings')) {
  const place = MAIN_ITEMS.find((i) => i.to !== '/' && before.startsWith(i.to))
  if (before.startsWith('/shared')) from = { label: 'Shared', to: before }
  else if (place?.to === '/collections') from = { label: place.label, to: before }
  else from = place ?? { label: 'Library', to: '/' }
}
const name = usePreference('profileName')
const results = ref<DrillResult[]>([])
const records = ref<PracticeRecord[]>([])
watch(
  libraryChanges,
  async () => {
    ;[results.value, records.value] = await Promise.all([
      drillResults.list(),
      practice.list(),
    ])
  },
  { immediate: true },
)

const days = computed(() => practiceDays(results.value, records.value))
const stats = computed(() => {
  const practised = days.value.filter((d) => d.ms > 0)
  return [
    {
      label: 'Practised',
      short: 'Practised',
      value: practiceTimeLabel(practised.reduce((s, d) => s + d.ms, 0)),
    },
    {
      label: 'Days practised',
      short: 'Days',
      value: `${practised.length} of ${days.value.length}`,
      // the phone keeps three: practised, streak and rounds
      wide: true,
    },
    {
      label: 'Current streak',
      short: 'Streak',
      value: streakLabel(days.value),
    },
    {
      label: 'Drill rounds',
      short: 'Rounds',
      value: String(practised.reduce((s, d) => s + d.rounds, 0)),
    },
  ]
})

// what is below the first steps waits for them, or they would push it down
const stepsRead = ref(false)
const accountSection = ref<InstanceType<typeof AccountSection>>()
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
  <div class="flex max-w-[660px] flex-col pb-4">
    <!-- phone: back to the place Profile was opened from -->
    <RouterLink
      v-if="onPhone"
      :to="from.to"
      class="-ml-2 flex h-11 w-fit items-center gap-0.5 rounded-control pr-2 text-[17px] text-accent"
    >
      <Icon name="chevron-left" :size="22" />{{ from.label }}
    </RouterLink>

    <header class="flex items-center gap-3 @rail/shell:gap-[18px]">
      <Avatar :initials="initials(name) || undefined" size="L" />
      <div class="min-w-0 flex-1">
        <h1 class="text-display wrap-anywhere">{{ name || 'Profile' }}</h1>
        <p v-if="user" class="mt-2 text-body wrap-anywhere text-ink-2">
          {{ user.email }}
        </p>
      </div>
      <Button
        kind="ghost"
        icon="pencil"
        label="Edit profile"
        class="w-10 gap-0 px-0 pointer-coarse:size-11 @rail/shell:w-auto @rail/shell:gap-2 @rail/shell:px-4 [&>span]:sr-only @rail/shell:[&>span]:not-sr-only @rail/shell:pointer-coarse:w-auto"
        @press="edit"
      />
    </header>

    <section aria-labelledby="practice-title" class="mt-6">
      <div class="flex items-baseline gap-2.5">
        <h2 id="practice-title" class="text-section">Practice</h2>
        <span class="text-meta font-medium text-ink-2">last 14 days</span>
        <RouterLink
          to="/progress"
          class="relative ml-auto flex items-center gap-0.5 rounded-control text-control font-medium text-ink-2 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3.5 pointer-fine:hover:text-ink"
        >
          Progress <Icon name="chevron-right" :size="16" />
        </RouterLink>
      </div>
      <Panel
        class="mt-3 grid grid-cols-3 divide-x divide-hair px-0 py-0 @rail/shell:grid-cols-4"
      >
        <div
          v-for="s in stats"
          :key="s.label"
          :class="[
            'px-3.5 py-3.5 @rail/shell:px-[18px]',
            s.wide && 'hidden @rail/shell:block',
          ]"
        >
          <p class="text-meta text-ink-2">
            <span class="@rail/shell:hidden">{{ s.short }}</span>
            <span class="hidden @rail/shell:inline">{{ s.label }}</span>
          </p>
          <p
            class="mt-1 text-[17px] leading-6 font-bold text-ink @rail/shell:text-[20px]"
          >
            {{ s.value }}
          </p>
        </div>
      </Panel>
    </section>

    <FirstSteps @sign-in="accountSection?.signIn()" @read="stepsRead = true" />

    <AccountSection v-if="account && stepsRead" ref="accountSection" :account="account" :user="user" />

    <section v-if="stepsRead" class="mt-[26px]">
      <Panel class="divide-y divide-hair px-0 py-0">
        <div
          v-if="installable || installed"
          class="flex min-h-16 items-center gap-3 px-[18px] py-3"
        >
          <div class="min-w-0 flex-1">
            <p class="text-body font-semibold text-ink">Install the app</p>
            <p class="text-meta text-ink-2">
              Opens from your home screen or dock, in its own window
            </p>
          </div>
          <InstallApp />
        </div>
        <RouterLink
          to="/settings"
          class="flex min-h-16 items-center gap-3 rounded-card px-[18px] py-3 pointer-fine:hover:bg-card-hover"
        >
          <div class="min-w-0 flex-1">
            <p class="text-body font-semibold text-ink">Settings</p>
            <p class="text-meta text-ink-2">
              Practice, sound, MIDI keyboard and appearance
            </p>
          </div>
          <Icon name="chevron-right" :size="18" class="text-ink-2" />
        </RouterLink>
      </Panel>
    </section>

    <Dialog v-model:open="editing" title="Edit profile">
      <form class="max-w-[420px]" @submit.prevent="save">
        <label
          for="profile-name"
          class="block text-meta font-semibold text-ink-2"
          >Name</label
        >
        <input
          id="profile-name"
          v-model="draft"
          type="text"
          autocomplete="given-name"
          maxlength="40"
          class="mt-1.5 h-10 w-full pointer-coarse:h-11 rounded-control border border-hair-strong bg-card px-3 text-body font-medium text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
        <p class="mt-2 text-meta text-ink-2">
          Your initials show as your avatar.
        </p>
      </form>
      <template #footer>
        <Button
          kind="ghost"
          label="Cancel"
          class="pointer-coarse:h-11"
          @press="editing = false"
        />
        <Button
          kind="primary"
          label="Save"
          class="pointer-coarse:h-11"
          @press="save"
        />
      </template>
    </Dialog>
  </div>
</template>
