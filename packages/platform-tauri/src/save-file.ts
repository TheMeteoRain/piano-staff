import type { SavedFile, ScoreExporter } from '@piano-staff/core'
import type { TauriBridge } from './midi-input'

/** Saves a file into the Downloads folder through the app's Rust side
 * (`src-tauri/src/saving.rs`); done, it is on the disk under its name. */
export function tauriSaveFile(bridge = globalBridge()): ScoreExporter['save'] {
  return async (file) => {
    await write(bridge!, file)
    return undefined
  }
}

/** Asks with the system's save dialog. */
export function tauriChoosePlace(
  bridge = globalBridge(),
): NonNullable<ScoreExporter['choosePlace']> {
  return async (name) => {
    const place = await bridge!.core.invoke<{
      id: number
      name: string
    } | null>('choose_place', { name })
    if (!place) return undefined
    return {
      name: place.name,
      save: (file) => write(bridge!, { ...file, name: place.name }, place.id),
    }
  }
}

const globalBridge = () => (globalThis as { __TAURI__?: TauriBridge }).__TAURI__

/** `place` is one the learner chose; without it the file goes to Downloads. */
async function write(
  { core: { invoke } }: TauriBridge,
  { name, data }: SavedFile,
  place?: number,
) {
  const id = await invoke<number>('start_saving', { name, place })
  try {
    for (const part of Array.isArray(data) ? data : [data])
      await invoke('save_part', part, { headers: { saving: String(id) } })
    await invoke('finish_saving', { id })
  } catch (error) {
    await invoke('stop_saving', { id }).catch(() => undefined)
    throw error
  }
}
