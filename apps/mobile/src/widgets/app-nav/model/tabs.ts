import type { IconName } from '@/shared/ui/icon'

export interface Tab {
  /** also the id of the tab's Frame */
  id: 'library' | 'exercises' | 'progress' | 'collections'
  label: string
  icon: IconName
}

/** The four places, as on the web tab bar: practising a piece is a page of
 * the Library, a collection a page of Collections, and Collections comes
 * last. */
export const TABS: Tab[] = [
  { id: 'library', label: 'Library', icon: 'library-big' },
  { id: 'exercises', label: 'Exercises', icon: 'target' },
  {
    id: 'progress',
    label: 'Progress',
    icon: 'chart-no-axes-column-increasing',
  },
  { id: 'collections', label: 'Collections', icon: 'bookmark' },
]
