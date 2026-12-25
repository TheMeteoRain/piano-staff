<script setup lang="ts">
// Backing up and restoring on the phone, as on web, in bottom sheets the
// page opens with `save()` and `choose()`. A backup goes to Downloads, which
// outlives the app, and the sheet then offers to share it, since a lost
// phone takes its Downloads along. Restoring checks the file and says what
// is in it before anything changes, then what was added. Closing the sheet
// while it restores lets the restore finish.
import { ref, shallowRef, watch } from 'nativescript-vue'
import {
  asksForSettings,
  backupLine,
  BadBackup,
  madeLines,
  makeBackup,
  NOT_MADE,
  NOT_READ,
  openBackup,
  restoreBackup,
  RESTORE_LINE,
  RESTORE_STOPPED,
  restoredLine,
  type Backup,
  type SavedFile,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'

const emit = defineEmits<{ restored: [] }>()
const adapters = useAdapters()

const savedOpen = ref(false)
const saving = defineModel<boolean>('saving', { default: false })
const file = shallowRef<SavedFile>()
const saved = ref({ title: '', line: '', leftOut: '' })

/** Saves a backup; done once its sheet is closed. */
async function save() {
  if (saving.value) return
  saving.value = true
  file.value = undefined
  try {
    const backup = await makeBackup(adapters, { appVersion: __APP_VERSION__ })
    const where = await adapters.exporter.save(backup.file)
    const lines = madeLines(backup)
    file.value = backup.file
    saved.value = {
      title: where ? 'Backup made' : 'Backup saved in Downloads',
      line: where
        ? 'Share it to keep it: this phone has no place for it that outlives the app.'
        : `${lines.saved}. Share it to keep a copy off this phone too.`,
      leftOut: lines.leftOut ?? '',
    }
  } catch (error) {
    console.warn('Could not save a backup', error)
    saved.value = { title: 'No backup saved', line: NOT_MADE, leftOut: '' }
  }
  saving.value = false
  savedOpen.value = true
  await new Promise<void>((closed) => {
    const stop = watch(savedOpen, () => {
      stop()
      closed()
    })
  })
}
async function share() {
  try {
    await adapters.exporter.share(file.value!)
  } catch (error) {
    console.warn('Could not share the backup', error)
  }
}

const open = ref(false)
const step = ref<
  'checking' | 'ready' | 'restoring' | 'stopped' | 'done' | 'refused'
>('checking')
const backup = shallowRef<Backup>()
const asks = ref(false)
const replaceSettings = ref(false)
const line = ref('')
const TITLES = {
  checking: 'Restore this backup?',
  ready: 'Restore this backup?',
  restoring: 'Restoring…',
  stopped: 'Restore stopped',
  done: 'Restore finished',
  refused: 'Can’t restore this file',
}

let picking = false
async function choose() {
  // one that is still going shows again
  if (step.value === 'restoring') {
    open.value = true
    return
  }
  if (picking) return
  picking = true
  let opened: Backup | undefined
  try {
    const picked = await adapters.files.pick()
    if (!picked) return
    backup.value = undefined
    replaceSettings.value = false
    step.value = 'checking'
    open.value = true
    opened = await openBackup(await picked.read())
    line.value = backupLine(opened)
    asks.value = asksForSettings(adapters.preferences, opened)
  } catch (error) {
    console.warn('Could not open the backup', error)
    line.value = error instanceof BadBackup ? error.message : NOT_READ
    open.value = true
  } finally {
    picking = false
  }
  backup.value = opened
  step.value = opened ? 'ready' : 'refused'
}

async function restore() {
  step.value = 'restoring'
  try {
    line.value = restoredLine(
      await restoreBackup(backup.value!, adapters, {
        replaceSettings: replaceSettings.value,
      }),
    )
    step.value = 'done'
    backup.value = undefined
  } catch (error) {
    console.warn('The restore stopped', error)
    line.value = RESTORE_STOPPED
    step.value = 'stopped'
  }
  libraryChanges.value++
  emit('restored')
}

defineExpose({ save, choose })
</script>

<template>
  <StackLayout>
    <BottomSheet v-model:open="savedOpen">
      <StackLayout>
        <Label :text="saved.title" textWrap="true" class="backup-title" />
        <Label :text="saved.line" textWrap="true" class="backup-text" />
        <Label
          v-if="saved.leftOut"
          :text="saved.leftOut"
          textWrap="true"
          class="backup-warn"
        />
        <Button
          v-if="file"
          label="Share…"
          class="backup-action"
          @press="share"
        />
        <Button
          :kind="file ? 'ghost' : 'primary'"
          label="Done"
          :class="file ? 'backup-second' : 'backup-action'"
          @press="savedOpen = false"
        />
      </StackLayout>
    </BottomSheet>
    <BottomSheet v-model:open="open">
      <StackLayout>
        <Label :text="TITLES[step]" textWrap="true" class="backup-title" />
        <Label
          :text="step === 'checking' ? 'Checking the file…' : line"
          textWrap="true"
          :class="
            step === 'ready' || step === 'restoring'
              ? 'backup-what'
              : 'backup-text'
          "
        />
        <Label
          v-if="step === 'ready' || step === 'restoring'"
          :text="RESTORE_LINE"
          textWrap="true"
          class="backup-text"
        />
        <GridLayout
          v-if="asks && step === 'ready'"
          columns="auto, *"
          class="backup-settings"
          accessible="true"
          accessibilityRole="checkbox"
          :accessibilityState="replaceSettings ? 'checked' : 'unchecked'"
          accessibilityLabel="Also replace my settings"
          @tap="replaceSettings = !replaceSettings"
        >
          <Checkbox :checked="replaceSettings" />
          <Label
            col="1"
            text="Also replace my settings"
            class="backup-settings-text"
          />
        </GridLayout>
        <Button
          v-if="step === 'ready' || step === 'restoring' || step === 'stopped'"
          :label="step === 'stopped' ? 'Try again' : 'Restore'"
          :loading="step === 'restoring'"
          class="backup-action"
          @press="restore"
        />
        <Button
          v-if="step !== 'checking' && step !== 'restoring'"
          :kind="step === 'done' || step === 'refused' ? 'primary' : 'ghost'"
          :label="
            step === 'ready' ? 'Cancel' : step === 'done' ? 'Done' : 'Close'
          "
          :class="
            step === 'done' || step === 'refused'
              ? 'backup-action'
              : 'backup-second'
          "
          @press="open = false"
        />
      </StackLayout>
    </BottomSheet>
  </StackLayout>
</template>

<style>
.backup-title {
  margin-bottom: 4;
  font-family: Figtree-Bold;
  font-size: 16;
  color: var(--ink);
}
.backup-what {
  margin-top: 4;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.backup-text {
  margin-top: 4;
  font-size: 15;
  color: var(--ink-2);
}
.backup-warn {
  margin-top: 8;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--warn);
}
.backup-settings {
  height: 44;
  margin-top: 8;
}
.backup-settings-text {
  margin-left: 12;
  vertical-align: center;
  font-size: 16;
  color: var(--ink);
}
.backup-action {
  margin-top: 16;
}
.backup-second {
  margin-top: 8;
}
</style>
