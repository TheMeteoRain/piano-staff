import type { Collection } from '../collection'
import type { BroughtIn } from './score-store'

/** What an update changes: the name, the pieces in it, whether it is
 * starred (starring sets starredAt to now; starring a starred one keeps
 * its place). */
export interface CollectionChanges {
  name?: string
  pieceIds?: string[]
  starred?: boolean
}

/** The learner's collections: named sets of the library's pieces. Names
 * are unique, compared ignoring case. */
export interface CollectionStore {
  /** The collections not deleted, oldest first. */
  list(): Promise<Collection[]>
  /** Saves a new collection, with these pieces in it; rejects with
   * NameTaken when another collection has the name. */
  add(name: string, pieceIds?: string[]): Promise<Collection>
  /** Renames a collection, sets its pieces or stars it, and bumps its updatedAt;
   * rejects with NameTaken for a name in use, and fails for a collection
   * that does not exist or was deleted. */
  update(id: string, changes: CollectionChanges): Promise<Collection>
  /** Marks the collection deleted; its pieces stay in the library. Resolves
   * with it, or undefined when there was none to delete. */
  remove(id: string): Promise<Collection | undefined>
  /** Brings a deleted collection back as it was, with a later updatedAt.
   * When another took its name it gets a free one (freeName). Fails for one
   * that never existed; one not deleted stays as it is. */
  restore(id: string): Promise<Collection>
  /** Brings in a collection from a backup under its own id. The newer
   * version stays; a deleted one comes back. When another has its name it
   * gets a free one (collectionToKeep). */
  bringIn(collection: Collection): Promise<BroughtIn>
}

/** Another collection already has the name. */
export class NameTaken extends Error {
  override name = 'NameTaken'
}
