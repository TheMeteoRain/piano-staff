<script setup lang="ts">
// Restoring a backup: `choose()` opens the file picker, then a dialog checks
// the file and says what is in it before anything changes. Restore adds it
// and the dialog ends on what was added. A file that can't be restored says
// why; a restore that stopped partway can go on. The learner's own settings
// are replaced only when they tick it.
import { ref, shallowRef, useTemplateRef } from 'vue'
import {
  asksForSettings,
  backupLine,
  BadBackup,
  NOT_READ,
  openBackup,
  restoreBackup,
  RESTORE_LINE,
  RESTORE_STOPPED,
  restoredLine,
  type Backup,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog } from '@/shared/ui/dialog'

const emit = defineEmits<{ restored: [] }>()
const adapters = useAdapters()
const input = useTemplateRef('input')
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
  restoring: 'Restore this backup?',
  stopped: 'Restore stopped',
  done: 'Restore finished',
  refused: 'Can’t restore this file',
}

defineExpose({ choose: () => input.value?.click() })

async function onPicked() {
  const file = input.value?.files?.[0]
  if (!file) return
  backup.value = undefined
  replaceSettings.value = false
  step.value = 'checking'
  open.value = true
  let opened: Backup | undefined
  try {
    opened = await openBackup(await file.arrayBuffer())
    line.value = backupLine(opened)
    asks.value = asksForSettings(adapters.preferences, opened)
  } catch (error) {
    console.warn('Could not open the backup', error)
    line.value = error instanceof BadBackup ? error.message : NOT_READ
  } finally {
    // the same file can be chosen again
    if (input.value) input.value.value = ''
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
    adapters.countUsage('restored')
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
</script>

<template>
  <input
    ref="input"
    type="file"
    accept=".zip,application/zip"
    class="sr-only"
    tabindex="-1"
    aria-hidden="true"
    data-testid="backup-input"
    @change="onPicked"
  />
  <!-- checking can't be left: the file picker can't be opened over it -->
  <Dialog
    v-model:open="open"
    :title="TITLES[step]"
    :width="480"
    :required="step === 'checking' || step === 'restoring'"
  >
    <p
      role="status"
      :class="step === 'ready' || step === 'restoring' ? 'font-semibold' : 'text-ink-2'"
    >
      {{ step === 'checking' ? 'Checking the file…' : line }}
    </p>
    <template v-if="step === 'ready' || step === 'restoring'">
      <p class="mt-1.5 text-ink-2">{{ RESTORE_LINE }}</p>
      <label
        v-if="asks"
        class="mt-3 flex min-h-11 w-fit items-center gap-3 text-ink"
      >
        <Checkbox v-model="replaceSettings" :disabled="step === 'restoring'" />
        Also replace my settings
      </label>
    </template>
    <template v-if="step !== 'checking'" #footer>
      <Button
        v-if="step === 'done'"
        label="Done"
        class="pointer-coarse:h-11"
        @press="open = false"
      />
      <template v-else>
        <Button
          kind="ghost"
          :label="step === 'refused' || step === 'stopped' ? 'Close' : 'Cancel'"
          :disabled="step === 'restoring'"
          class="pointer-coarse:h-11"
          @press="open = false"
        />
        <Button
          v-if="step !== 'refused'"
          :label="step === 'stopped' ? 'Try again' : 'Restore'"
          :loading="step === 'restoring'"
          class="pointer-coarse:h-11"
          @press="restore"
        />
      </template>
    </template>
  </Dialog>
</template>
