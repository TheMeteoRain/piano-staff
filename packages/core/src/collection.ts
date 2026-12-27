import type { Piece } from './piece'
import type { CollectionChanges } from './ports/collection-store'

// Version of the stored collection shape.
export const COLLECTION_SCHEMA_VERSION = 1

/** A named set of pieces in the learner's library (FEATURES.md ›
 * Organising the Library › Collections). A piece can be in any number of
 * collections; deleting a collection doesn't delete its pieces. Records are never
 * hard-deleted, so a sync layer can later replay deletions. */
export interface Collection {
  id: string
  /** unique among the collections, compared ignoring case */
  name: string
  /** the pieces in it in the learner's order, a new one at the end; a deleted piece's id
   * stays, so it is back in its place when the deletion is undone */
  pieceIds: string[]
  /** when each of them was put in it, by the piece's id */
  addedAt: Record<string, string>
  /** when the learner starred it (it then lists under Collections in the
   * sidebar and rail), or null */
  starredAt: string | null
  createdAt: string
  updatedAt: string
  deleted: boolean
  schemaVersion: number
}

/** The pieces of a collection with when each was put in: `at` for those
 * not in it before. One taken out and put back counts from then. */
function holding(pieceIds: string[], at: string, before?: Collection['addedAt']) {
  const ids = [...new Set(pieceIds)]
  return {
    pieceIds: ids,
    addedAt: Object.fromEntries(ids.map((id) => [id, before?.[id] ?? at])),
  }
}

/** A collection with these changes made to it now. */
export function changedCollection(
  collection: Collection,
  { name, pieceIds, starred }: CollectionChanges,
  now = new Date(),
): Collection {
  const at = now.toISOString()
  return {
    ...collection,
    ...(name !== undefined && { name: name.trim() }),
    ...(pieceIds && holding(pieceIds, at, collection.addedAt)),
    ...(starred !== undefined && {
      starredAt: starred ? (collection.starredAt ?? at) : null,
    }),
    updatedAt: at,
  }
}

export function newCollection(
  name: string,
  pieceIds: string[] = [],
  now = new Date(),
): Collection {
  const at = now.toISOString()
  return {
    id: crypto.randomUUID(),
    name: name.trim(),
    ...holding(pieceIds, at),
    starredAt: null,
    createdAt: at,
    updatedAt: at,
    deleted: false,
    schemaVersion: COLLECTION_SCHEMA_VERSION,
  }
}

/** The starred collections, in the order they were starred. */
export const starredCollections = (collections: Collection[]) =>
  collections
    .filter((c) => c.starredAt)
    .sort((a, b) => a.starredAt!.localeCompare(b.starredAt!))

const folded = (name: string) => name.trim().toLocaleLowerCase()

/** The collection already called `name` (ignoring case and the spaces
 * around it), other than the one with `exceptId` (the one being renamed). */
export const collectionNamed = (
  collections: Collection[],
  name: string,
  exceptId?: string,
): Collection | undefined =>
  collections.find(
    (c) => c.id !== exceptId && folded(c.name) === folded(name),
  )

/** The pieces in a collection that are still in the library, in the
 * collection's order. */
export const collectionPieces = (collection: Collection, pieces: Piece[]) => {
  const byId = new Map(pieces.map((p) => [p.id, p]))
  return collection.pieceIds.flatMap((id) => byId.get(id) ?? [])
}

/** Whether the pieces are in a collection: all (true), none (false) or
 * some ('mixed'). */
export function holds(
  collection: Collection,
  pieceIds: string[],
): boolean | 'mixed' {
  const inside = pieceIds.filter((id) => collection.pieceIds.includes(id))
  return inside.length === 0
    ? false
    : inside.length === pieceIds.length
      ? true
      : 'mixed'
}

/** A collection's pieces with these added (when `on`) or taken out. */
export const withPieces = (
  collection: Collection,
  pieceIds: string[],
  on: boolean,
): string[] =>
  on
    ? [...new Set([...collection.pieceIds, ...pieceIds])]
    : collection.pieceIds.filter((id) => !pieceIds.includes(id))

/** "1 score", "4 scores": a collection's row on the Collections screen. */
export const scoreCount = (n: number) => `${n} ${n === 1 ? 'score' : 'scores'}`

/** The line under the Collections screen's title: "3 collections · a score
 * can be in several", or "Keep scores together" with none. */
export const collectionsSummary = (count: number) =>
  count === 0
    ? 'Keep scores together'
    : `${count} ${count === 1 ? 'collection' : 'collections'} · a score can be in several`

/** The line under a collection's title: "3 scores · a collection", "No
 * scores yet · a collection". */
export const collectionSummary = (count: number) =>
  `${count === 0 ? 'No scores yet' : scoreCount(count)} · a collection`

/** The line the New collection dialog shows about the pieces going into
 * it ("Clair de lune goes into it", "3 pieces go into it"), and its
 * footer note ("Adds Clair de lune", "Adds 3 pieces"). */
export function addingLines(titles: string[]): { into: string; adds: string } {
  const what = titles.length === 1 ? titles[0]! : `${titles.length} scores`
  return {
    into: `${what} ${titles.length === 1 ? 'goes' : 'go'} into it`,
    adds: `Adds ${what}`,
  }
}

/** A name for a collection coming back: its own, or "Duets (2)" when
 * another took it meanwhile. */
export function freeName(collections: Collection[], collection: Collection) {
  let name = collection.name
  for (let n = 2; collectionNamed(collections, name, collection.id); n++)
    name = `${collection.name} (${n})`
  return name
}

/** The names of the collections a piece is in, oldest first. */
export const collectionNames = (collections: Collection[], pieceId: string) =>
  collections.filter((c) => c.pieceIds.includes(pieceId)).map((c) => c.name)

// "A", "A and B", "A, B and C"
export const listed = (names: string[]) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/** The collection mark's accessible name ("In 2 collections: Exam pieces and Sight-reading"). */
export const collectionMark = (names: string[]) => ({
  label: `In ${names.length} ${names.length === 1 ? 'collection' : 'collections'}: ${listed(names)}`,
})

/** The phone piece sheet's Add to collection value: the collection's name
 * when the piece is in one, otherwise how many ("0", "2"). */
export const collectionsValue = (names: string[]) =>
  names.length === 1 ? names[0]! : String(names.length)
