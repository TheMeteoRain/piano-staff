import type { InjectionKey } from 'vue'
import type { SettingHighlight, SettingsCategory } from '@piano-staff/core'

/** What the place showing settings tells its rows and groups: a row's text
 * (undefined when the row is not shown) and whether a category's group is
 * shown. */
export interface SettingsView {
  /** the descriptions show at every width, not only from the rail width */
  described?: boolean
  searching(): boolean
  row(
    id: string,
  ): { label: string; help?: string; highlight?: SettingHighlight } | undefined
  shows(category: SettingsCategory): boolean
}
export const settingsView: InjectionKey<SettingsView> = Symbol('settingsView')
