// Saving a backup, from Settings or before deleting everything: made once at
// a time, and what came of the last one shows wherever it was asked for.
import { ref } from 'vue'
import {
  backupName,
  madeLines,
  makeBackup,
  NOT_MADE,
  type CountUsage,
  type LearnerData,
  type ScoreExporter,
} from '@piano-staff/core'

const busy = ref(false)
const made = ref<{ saved?: string; problem?: string }>()

/** Whether a backup is being made, and how the last one ended. */
export const useBackupMade = () => ({ busy, made })

const appVersion = async () => {
  try {
    return ((await (await fetch('/version.json')).json()) as { version: string })
      .version
  } catch {
    return undefined
  }
}

/** Makes a backup and saves it where the learner chooses, or as a download
 * where the platform can't ask. Cancelling makes none. */
export async function saveBackup(
  adapters: LearnerData & { exporter: ScoreExporter; countUsage: CountUsage },
) {
  if (busy.value) return
  busy.value = true
  made.value = undefined
  try {
    // asked first: a browser opens the dialog only right after the press
    const { exporter } = adapters
    const place = await exporter.choosePlace?.(backupName(new Date()))
    if (exporter.choosePlace && !place) return
    const backup = await makeBackup(adapters, { appVersion: await appVersion() })
    await (place ?? exporter).save(backup.file)
    adapters.countUsage('backed-up')
    const { saved, leftOut } = madeLines(backup, place?.name)
    made.value = { saved, problem: leftOut }
  } catch (error) {
    console.warn('Could not save a backup', error)
    made.value = { problem: NOT_MADE }
  } finally {
    busy.value = false
  }
}
