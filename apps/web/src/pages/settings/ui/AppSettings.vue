<script setup lang="ts">
// Settings › App and About. App: installing (where the browser offers it),
// whether the app works offline (its service worker is in place),
// how many scores the device keeps and their size, the helper guides
// (Tips and guides, Show tips again: disabled until one was closed), saving a
// backup and restoring one, putting the settings back to their defaults,
// deleting everything on the device (asked first, with what there is and a
// way to save a backup). About: the update log with the
// version, the desktop app's updates, privacy and the open-source licences, then what the
// developer says of the app's price.
import { onMounted, ref, useTemplateRef } from 'vue'
import {
  deleteAllData,
  deleteAllLine,
  libraryStorageLabel,
  resetGuides,
  resetSettings,
  updateLine,
} from '@piano-staff/core'
import { RestoreBackup, saveBackup, useBackupMade } from '@/features/backup'
import { useAdapters } from '@/shared/adapters'
import { useAppUpdate } from '@/shared/lib/app-updates'
import { install, installed } from '@/shared/lib/install-prompt'
import { usePreference } from '@/shared/lib/preferences'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Icon } from '@/shared/ui/icon'
import { Switch } from '@/shared/ui/switch'
import { serviceWorker } from '../model/settings'
import SettingsGroup from './SettingsGroup.vue'
import { SettingsRow } from '@/shared/ui/settings-row'

const adapters = useAdapters()
const { scores, preferences } = adapters
const { busy: backingUp, made } = useBackupMade()
const { state: update, restart } = useAppUpdate()
const tipsAndGuides = usePreference('tipsAndGuides')
const seenGuides = usePreference('seenGuides')
const offline = ref<'saving' | 'ready' | 'not-saved'>('saving')
const stored = ref('')
const confirming = ref(false)
const restorer = useTemplateRef('restorer')

onMounted(async () => {
  if (serviceWorker) {
    void navigator.serviceWorker.ready.then(() => (offline.value = 'ready'))
    // the browser refused it, for example for the site's certificate
    setTimeout(async () => {
      if (!(await navigator.serviceWorker.getRegistration()))
        offline.value = 'not-saved'
    }, 5000)
  }
  await readStored()
})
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

function reset() {
  resetSettings(preferences)
  confirming.value = false
}

// Delete local data: asks with what there is, then the app starts again on
// the empty Library
const deleteOpen = ref(false)
const deleteLine = ref('')
const deleting = ref<'no' | 'now' | 'waiting' | 'failed'>('no')
async function askDelete() {
  const { collections, practice, drillResults, account } = adapters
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
    !!account?.user(),
  )
  deleting.value = 'no'
  // says only what is saved from here
  made.value = undefined
  deleteOpen.value = true
}
async function deleteEverything() {
  deleting.value = 'now'
  // a tab the browser put to sleep holds the data until it closes
  const slow = setTimeout(() => (deleting.value = 'waiting'), 5000)
  try {
    await deleteAllData(adapters)
  } catch (error) {
    console.warn('Could not delete the data', error)
    deleting.value = 'failed'
  } finally {
    clearTimeout(slow)
  }
}
</script>

<template>
  <SettingsGroup
    id="app"
    title="App"
    :rows="[
      'install',
      'offline',
      'stored',
      'tips',
      'tips-again',
      'back-up',
      'restore',
      'reset',
      'delete-all',
    ]"
  >
    <SettingsRow id="install">
      <span
        v-if="installed"
        class="flex items-center gap-1.5 text-control font-semibold text-ok"
      >
        <Icon name="check" :size="16" />Installed
      </span>
      <Button
        v-else
        kind="ghost"
        label="Install"
        class="pointer-coarse:h-11"
        @press="install"
      />
    </SettingsRow>
    <SettingsRow id="offline">
      <span
        v-if="offline === 'ready'"
        class="flex items-center gap-1.5 text-control font-semibold text-ok"
      >
        <Icon name="check" :size="16" />Ready
      </span>
      <span v-else class="text-control text-ink-2">{{
        offline === 'saving' ? 'Saving…' : 'Not saved'
      }}</span>
    </SettingsRow>
    <SettingsRow id="stored">
      <span class="text-body whitespace-nowrap text-ink" data-testid="stored">{{
        stored
      }}</span>
    </SettingsRow>
    <SettingsRow id="tips">
      <Switch v-model="tipsAndGuides" aria-label="Tips and guides" />
    </SettingsRow>
    <!-- the dimmed row fades its button once, as a stepper's row does -->
    <SettingsRow id="tips-again" :dim="!tipsAndGuides">
      <Button
        kind="ghost"
        label="Show again"
        class="pointer-coarse:h-11"
        :class="!tipsAndGuides && 'disabled:opacity-100!'"
        :disabled="!tipsAndGuides || !seenGuides"
        @press="resetGuides(preferences)"
      />
    </SettingsRow>
    <SettingsRow id="back-up">
      <!-- once one was saved, its name; what went wrong, at every width -->
      <template v-if="made" #line>
        <div role="status" class="mt-[3px] text-meta break-words text-ink-2">
          <p v-if="made.saved">{{ made.saved }}</p>
          <p v-if="made.problem" class="font-semibold text-warn">
            {{ made.problem }}
          </p>
        </div>
      </template>
      <Button
        kind="ghost"
        label="Save backup…"
        class="pointer-coarse:h-11"
        :loading="backingUp"
        @press="saveBackup(adapters)"
      />
    </SettingsRow>
    <SettingsRow id="restore">
      <Button
        kind="ghost"
        label="Choose a file…"
        class="pointer-coarse:h-11"
        @press="restorer?.choose()"
      />
    </SettingsRow>
    <SettingsRow id="reset">
      <Button
        kind="ghost"
        label="Reset…"
        class="text-warn pointer-coarse:h-11"
        @press="confirming = true"
      />
    </SettingsRow>
    <SettingsRow id="delete-all">
      <Button
        kind="ghost"
        label="Delete…"
        class="text-warn pointer-coarse:h-11"
        @press="askDelete"
      />
    </SettingsRow>
  </SettingsGroup>

  <RestoreBackup ref="restorer" @restored="readStored" />

  <SettingsGroup
    id="about"
    title="About"
    :rows="['version', 'updates', 'privacy', 'licences']"
  >
    <SettingsRow id="version" to="/settings/updates">
      <Icon name="chevron-right" :size="16" class="text-ink-2" />
    </SettingsRow>
    <SettingsRow id="updates">
      <template v-if="update" #line>
        <p role="status" class="mt-[3px] text-meta text-ink-2">
          {{ updateLine(update) }}
        </p>
      </template>
      <Button
        v-if="update?.kind === 'ready'"
        kind="ghost"
        label="Restart now"
        class="pointer-coarse:h-11"
        @press="restart"
      />
    </SettingsRow>
    <SettingsRow id="privacy" to="/settings/privacy">
      <Icon name="chevron-right" :size="16" class="text-ink-2" />
    </SettingsRow>
    <SettingsRow id="licences" to="/settings/licences">
      <Icon name="chevron-right" :size="16" class="text-ink-2" />
    </SettingsRow>
  </SettingsGroup>

  <SettingsGroup
    id="about"
    anchor="notice"
    :rows="['notice']"
    title="A note from the developer"
  >
    <div class="max-w-[65ch] space-y-3 py-4 text-body leading-[1.6] text-ink">
      <p>
        I made Musical Sight because I couldn’t find an app to import a score,
        read it, hear it and practise it without features locked behind a
        subscription or ads popping up.
      </p>
      <p>
        The features in this app are free, and there are no ads. The only
        exceptions are the ones that cost money to keep running: servers,
        accounts and their synced data, and the AI models that turn photos into
        scores.
      </p>
      <p>
        Those are free today too, but might become paid in the future.
        Everything else will always be free.
      </p>
      <p>
        If Musical Sight has helped you on your musical journey and you are
        financially secure, you are free to support the project with a small
        donation.
      </p>
      <a
        href="https://www.buymeacoffee.com/meteorain"
        target="_blank"
        rel="noreferrer"
        class="block w-fit rounded-control"
      >
        <img
          src="/buy-me-a-coffee.webp"
          alt="Buy me a coffee"
          width="217"
          height="60"
          class="h-[60px] w-[217px]"
        />
      </a>
    </div>
  </SettingsGroup>

  <Dialog v-model:open="confirming" title="Reset settings?">
    <p class="text-ink-2">
      Every setting on this page goes back to its default. Your scores, progress
      and profile stay.
    </p>
    <template #footer>
      <Button kind="ghost" label="Cancel" @press="confirming = false" />
      <Button label="Reset settings" @press="reset" />
    </template>
  </Dialog>

  <Dialog
    v-model:open="deleteOpen"
    title="Delete local data?"
    :required="deleting === 'now' || deleting === 'waiting'"
  >
    <p class="text-ink-2">{{ deleteLine }}</p>
    <div v-if="made" role="status" class="mt-3 break-words">
      <p v-if="made.saved">{{ made.saved }}</p>
      <p v-if="made.problem" class="font-semibold text-warn">
        {{ made.problem }}
      </p>
    </div>
    <p
      v-if="deleting === 'waiting' || deleting === 'failed'"
      role="alert"
      class="mt-3 font-semibold text-warn"
    >
      {{
        deleting === 'waiting'
          ? 'Close this app’s other tabs to finish.'
          : 'Not everything could be deleted. Try again.'
      }}
    </p>
    <template #footer>
      <Button
        kind="ghost"
        label="Cancel"
        :disabled="deleting === 'now' || deleting === 'waiting'"
        @press="deleteOpen = false"
      />
      <Button
        kind="ghost"
        label="Save backup…"
        :loading="backingUp"
        :disabled="deleting === 'now' || deleting === 'waiting'"
        @press="saveBackup(adapters)"
      />
      <Button
        kind="warn"
        label="Delete local data"
        :disabled="backingUp"
        :loading="deleting === 'now' || deleting === 'waiting'"
        @press="deleteEverything"
      />
    </template>
  </Dialog>
</template>
