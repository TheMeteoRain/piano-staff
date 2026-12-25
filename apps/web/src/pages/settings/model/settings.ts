// What the Settings page holds: core's categories and setting rows (with
// Developer only in DEVELOPMENT_TOOLS builds), each category with its icon.
import type { InjectionKey } from 'vue'
import {
  MATCH_THEME_LINE,
  SETTINGS as ALL_SETTINGS,
  SETTINGS_CATEGORIES,
  WHITE_PAPER_LINE,
  type SearchableSetting,
  type SettingHighlight,
  type SettingsCategory,
} from '@piano-staff/core'
import { developmentTools } from '@/shared/lib/development-tools'
import type { IconName } from '@/shared/ui/icon'

export type CategoryId = SettingsCategory

const ICONS: Record<CategoryId, IconName> = {
  drills: 'target',
  sound: 'volume-1',
  midi: 'keyboard-music',
  appearance: 'contrast',
  app: 'smartphone',
  about: 'info',
  developer: 'wrench',
}

export const CATEGORIES: { id: CategoryId; label: string; icon: IconName }[] =
  SETTINGS_CATEGORIES.filter(
    (c) => developmentTools || c.id !== 'developer',
  ).map((c) => ({ ...c, icon: ICONS[c.id] }))

export { MATCH_THEME_LINE, WHITE_PAPER_LINE }

export const SETTINGS: SearchableSetting<CategoryId>[] = ALL_SETTINGS.filter(
  (s) => developmentTools || s.category !== 'developer',
)

// the desktop app bundles every file and has no service worker
export const serviceWorker =
  import.meta.env.MODE !== 'tauri' && 'serviceWorker' in navigator

/** What the page tells its rows and groups: a row's text (undefined when
 * the row is not shown) and whether a category's group is shown. */
export interface SettingsView {
  searching(): boolean
  row(
    id: string,
  ): { label: string; help?: string; highlight?: SettingHighlight } | undefined
  shows(category: CategoryId): boolean
}
export const settingsView: InjectionKey<SettingsView> = Symbol('settingsView')
