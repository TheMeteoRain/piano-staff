import type { IconName } from '@/shared/ui/icon'

/** One choice in a ChoiceMenu or ChoiceSheet: a stage, or a collection in
 * an Add to collection checklist. */
export interface Choice {
  label: string
  /** a line under the label (sheets) */
  hint?: string
  icon?: IconName
  /** on (a check), off, or 'mixed' (some of the chosen pieces: a dash);
   * undefined draws neither */
  checked?: boolean | 'mixed'
  /** a divider goes before it */
  group?: boolean
  /** the menu stays open after it runs (a checklist applies each tap) */
  keepOpen?: boolean
  run: () => void
}
