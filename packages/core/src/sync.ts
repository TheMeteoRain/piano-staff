import type { Piece } from './piece'
import type { Patch } from './score-edit/patch'
import type { SyncRecord, SyncServer, SyncStore } from './ports/sync'

/** A piece travels with its saved edits, so the newest version of a score
 * replaces an older one whole. */
export interface SyncedPiece {
  piece: Piece
  patches: Patch[]
}

export interface SyncResult {
  sent: number
  received: number
  /** titles of pieces too large to sync; they stay on this device */
  tooLarge: string[]
}

/** The device was synced with another account: its library would be added
 * to this one, so the person has to say so (`join`). */
export class OtherAccount extends Error {
  override name = 'OtherAccount'
}

/** below the backend's 10 MB limit on a request */
const LARGEST = 8_000_000
const BATCH = 1_000_000
const BATCH_RECORDS = 100

const asPiece = (record: SyncRecord) =>
  record.kind === 'piece' ? (record.body as SyncedPiece) : undefined

/** Brings this device and the account's backend to the same records: sends
 * what changed here, then takes what changed elsewhere. The newest version
 * of a record wins, on every device; practice time from both counts. Stopped
 * halfway, the next run carries
 * on. A piece's score file always goes ahead of the piece. `received` is called
 * after each record that changed here. */
export async function sync(
  store: SyncStore,
  server: SyncServer,
  user: string,
  { join = false, received = () => {} } = {},
): Promise<SyncResult> {
  let state = await store.state()
  if (state && state.user !== user && !join) throw new OtherAccount()
  if (state?.user !== user) {
    state = { user, seq: 0 }
    await store.saveState(state)
  }
  const result: SyncResult = { sent: 0, received: 0, tooLarge: [] }

  async function take(record: SyncRecord) {
    const piece = asPiece(record)?.piece
    // the file goes along even when it is here: it may be a deleted piece's,
    // cleaned up before the record is stored
    const file =
      piece && !piece.deleted
        ? ((await store.file(piece.scoreHash)) ??
          (await server.file(piece.scoreHash)))
        : undefined
    if (await store.apply(record, file)) {
      result.received++
      received()
    }
  }

  async function send(batch: SyncRecord[]) {
    if (!batch.length) return
    const newer = await server.push(batch)
    const refused = new Set(newer.map((r) => `${r.kind}/${r.id}`))
    for (const record of batch)
      if (!refused.has(`${record.kind}/${record.id}`)) {
        await store.markSynced(record)
        result.sent++
      }
    for (const record of newer) await take(record)
  }

  async function sendChanged() {
    result.tooLarge = []
    let batch: SyncRecord[] = []
    let size = 0
    for (const record of await store.changed()) {
      const piece = asPiece(record)?.piece
      const bytes = JSON.stringify(record).length
      const file =
        piece && !piece.deleted ? await store.file(piece.scoreHash) : undefined
      // without its file a piece can't be opened anywhere else
      if (piece && !piece.deleted && !file) continue
      if (bytes > LARGEST || (file && file.byteLength > LARGEST)) {
        if (piece) result.tooLarge.push(piece.title)
        continue
      }
      if (file && !(await server.hasFile(piece!.scoreHash)))
        await server.putFile(piece!.scoreHash, file)
      if (size + bytes > BATCH || batch.length === BATCH_RECORDS) {
        await send(batch)
        batch = []
        size = 0
      }
      batch.push(record)
      size += bytes
    }
    await send(batch)
  }

  await sendChanged()
  for (let more = true; more;) {
    const page = await server.changes(state.seq)
    for (const record of page.records) await take(record)
    state = { user, seq: page.seq }
    await store.saveState(state)
    more = page.more
  }
  // practice time put together from both sides
  if (result.received) await sendChanged()
  return result
}
