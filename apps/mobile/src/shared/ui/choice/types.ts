import type { IconName } from '../icon'

/** One row of a ChoiceSheet: a choice that runs on tap. `checked` marks the
 * current one (a check) or, in a checklist, the box's state. */
export interface Choice {
  label: string
  hint?: string
  icon?: IconName
  checked?: boolean | 'mixed'
  /** a checklist row: the sheet stays open after the tap */
  keepOpen?: boolean
  /** shown at 40% and does nothing */
  disabled?: boolean
  /** starts a group: a divider above it */
  group?: boolean
  run: () => void
}
