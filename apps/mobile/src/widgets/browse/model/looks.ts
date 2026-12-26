import { Screen } from '@nativescript/core'
import type { BrowseLook } from '@piano-staff/core'
import type { IconName } from '@/shared/ui/icon'

/** The three ways the lists show scores. */
export const LOOKS: { value: BrowseLook; label: string; icon: IconName }[] = [
  { value: 'lines', label: 'First lines', icon: 'align-justify' },
  { value: 'pages', label: 'Pages', icon: 'layout-grid' },
  { value: 'names', label: 'Names', icon: 'list' },
]
// pages stand beside each other, at least two
const ROOM = Screen.mainScreen.widthDIPs - 32
export const PAGES_ACROSS = Math.max(2, Math.floor(ROOM / 200))
export const PAGE_TILE = ROOM / PAGES_ACROSS
