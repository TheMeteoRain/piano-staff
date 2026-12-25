// Deleting with Undo, and deleting everything on the device. A deleted piece
// stays whole while Undo is offered; after that its files and edits are
// removed from the device and only its record stays, which tells other
// devices of the deletion.
import type { Account } from './ports/account'
import type { DeviceData } from './ports/device-data'
import type { Preferences } from './ports/preferences'
import type { ScoreStore } from './ports/score-store'
import type { ThumbnailImages } from './ports/thumbnail-images'
import { listed } from './collection'
import type { Piece } from './piece'

/** A deletion this recent may still have its Undo showing, here or in
 * another tab: far longer than the toast's 4 s, as it can be held. */
export const UNDO_LIMIT_MS = 24 * 60 * 60 * 1000

/** Whether a deletion made at `updatedAt` can still be undone. */
export const undoable = (
  { updatedAt }: Pick<Piece, 'updatedAt'>,
  now = Date.now(),
) => now - Date.parse(updatedAt) < UNDO_LIMIT_MS

/** Now, or just after the record's last change when the clock is not past
 * it: a deletion and its Undo each win over the version before in sync. */
export const changeTime = (
  { updatedAt }: { updatedAt: string },
  now = Date.now(),
) => new Date(Math.max(now, (Date.parse(updatedAt) || 0) + 1)).toISOString()

/** The deleted pieces `gone` picks, and which of `files` (by hash; those of
 * the picked pieces when not given) no other piece has. */
export function leftOver(
  pieces: Piece[],
  gone: (piece: Piece) => boolean,
  files?: string[],
) {
  const due = pieces.filter((p) => p.deleted && gone(p))
  const picked = new Set(due)
  const used = new Set(
    pieces.filter((p) => !picked.has(p)).map((p) => p.scoreHash),
  )
  const unused = [...new Set(files ?? due.map((p) => p.scoreHash))].filter(
    (hash) => !used.has(hash),
  )
  return { due, unused }
}

/** Removes from the device what only deleted pieces used, once their Undo
 * is gone: those deleted longer ago than the limit, and `finished`, the
 * deletions whose Undo this app showed and took away. One deleted again
 * since is another deletion, with an Undo of its own. */
export async function cleanUpDeleted(
  {
    scores,
    thumbnails,
  }: { scores: ScoreStore; thumbnails?: Pick<ThumbnailImages, 'remove'> },
  finished: Piece[] = [],
) {
  const over = new Set(finished.map((p) => `${p.id} ${p.updatedAt}`))
  const files = await scores.cleanUp(
    (p) => over.has(`${p.id} ${p.updatedAt}`) || !undoable(p),
  )
  for (const hash of files) await thumbnails?.remove(hash)
}

/** "Scheiden und Meiden was deleted", "2 pieces were deleted" */
export const deletedLine = (pieces: Pick<Piece, 'title'>[]) =>
  pieces.length === 1
    ? `${pieces[0]!.title} was deleted`
    : `${pieces.length} pieces were deleted`

export const collectionDeletedLine = (name: string) =>
  `${name} was deleted. Its pieces stay in your library.`

export interface DataCounts {
  pieces: number
  collections: number
  practised: number
  drills: number
}

/** What Delete local data asks: names what there is on the device. */
export function deleteAllLine(counts: DataCounts, signedIn = false): string {
  const some = (n: number, one: string) =>
    n ? [`${n} ${one}${n === 1 ? '' : 's'}`] : []
  const what = listed([
    ...some(counts.pieces, 'piece'),
    ...some(counts.collections, 'collection'),
    ...(counts.practised ? ['practice history'] : []),
    ...(counts.drills ? ['drill results'] : []),
    'settings',
  ])
  return `This removes your ${what} from this device. It can’t be undone.${signedIn ? ' You are signed out, and your online account keeps its copy: sign in again to get your music back.' : ''}`
}

/** the sign-in server gets this long to hear of the sign-out */
const SIGN_OUT_MS = 3000

/** Deletes everything the learner has on this device, then starts the app
 * again. Signed out first, so sync neither deletes from the account nor
 * brings anything back. */
export async function deleteAllData({
  account,
  preferences,
  data,
}: {
  account?: Account
  preferences: Preferences
  data: DeviceData
}) {
  if (account?.user())
    await Promise.race([
      account.signOut(),
      new Promise((done) => setTimeout(done, SIGN_OUT_MS)),
    ])
  preferences.clear()
  await data.clear()
  data.restart()
}
