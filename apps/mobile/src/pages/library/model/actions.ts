import type { Choice } from '@/shared/ui/choice'
import type { IconName } from '@/shared/ui/icon'

/** A row of a piece's actions sheet. */
export interface PieceAction {
  icon: IconName
  label: string
  /** the current choice, shown before the chevron */
  value?: string
  /** its choices, in their own sheet */
  sub?: Choice[]
  /** the choices are a checklist */
  checklist?: boolean
  warn?: boolean
  run?: () => void
}
