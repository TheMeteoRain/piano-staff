import type { Component } from 'vue'
import {
  ChartNoAxesColumnIncreasing,
  LibraryBig,
  Bookmark,
  SlidersHorizontal,
  Target,
} from 'lucide-vue-next'

export interface NavItem {
  label: string
  to: string
  icon: Component
}

/** The four places (practising a piece is a page of the Library; a
 * collection is a page of Collections), Collections last so the starred
 * collections can list under it:
 * the sidebar and rail list them, the phone tab bar too. */
export const MAIN_ITEMS: NavItem[] = [
  { label: 'Library', to: '/', icon: LibraryBig },
  { label: 'Exercises', to: '/exercises', icon: Target },
  { label: 'Progress', to: '/progress', icon: ChartNoAxesColumnIncreasing },
  { label: 'Collections', to: '/collections', icon: Bookmark },
]

export const SETTINGS_ITEM: NavItem = {
  label: 'Settings',
  to: '/settings',
  icon: SlidersHorizontal,
}
