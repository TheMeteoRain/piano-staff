import type { Fact, ReadScore } from '@piano-staff/core'
import type { Music } from '@/entities/music'

/** A piece as the browsing lists show it. */
export interface BrowseItem {
  id: string
  title: string
  composer: string
  music: Music
  /** at the end of its line: "Today", "Backlog", "In library" */
  status: string
  /** the status has a check before it: the learner has it already */
  checked?: boolean
  /** the status is that a newer score is there to take */
  update?: boolean
  /** how hard it is, then in the Library who can see it (pieceTags) */
  tags: string[]
  /** the names of the collections it is in */
  collections?: string[]
  key?: string
  bars?: string
  /** how many scores of it there are, in Shared */
  versions?: number
  /** what a search found it by, when its title and composer don't say */
  found?: string
  /** all that is known of it, for its page, with what was read from its
   * score */
  facts: (read: ReadScore) => Fact[]
}
