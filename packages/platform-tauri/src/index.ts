// Tauri adapters for the desktop app; its other ports use platform-web.
export { tauriAccount } from './account'
export { tauriAppUpdates } from './app-updates'
export { tauriOpenedFiles } from './opened-file'
export { tauriMidiInput, type TauriBridge } from './midi-input'
export { tauriSendReports } from './send-reports'
export { tauriSoundOutputs } from './sound-outputs'
export { tauriSystemParts } from './system-parts'
export { tauriChoosePlace, tauriSaveFile } from './save-file'
