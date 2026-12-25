import {
  changedAt,
  changeTime,
  leftOver,
  newPiece,
  pieceToKeep,
  sha256,
  undoable,
  type BroughtIn,
  type Patch,
  type Piece,
  type PieceChanges,
  type PieceDetails,
  type PieceDraft,
  type PieceScore,
  type ScoreStore,
  type Transcription,
  type WholePiece,
} from '@piano-staff/core'

/** The SQL calls the store makes. The SQLite plugin's database fits as is;
 * tests pass sql.js. */
export interface SqlDatabase {
  execute(sql: string, params?: string[]): Promise<unknown>
  select(sql: string, params?: string[]): Promise<Record<string, unknown>[]>
  /** Runs `action`, whose calls all take effect together or not at all. */
  transaction(action: () => Promise<void>): Promise<unknown>
}

/** Score files, named by their SHA-256 hash. */
export interface FileVault {
  write(hash: string, data: ArrayBuffer): Promise<void>
  read(hash: string): Promise<ArrayBuffer | undefined>
  exists(hash: string): Promise<boolean>
  remove(hash: string): Promise<void>
  /** Removes every file. */
  clear(): Promise<void>
}

/** A transcription as stored: each line's crop by its hash in the vault. */
type StoredTranscription = Omit<Transcription, 'lines'> & {
  lines: (Omit<Transcription['lines'][number], 'crop'> & { crop: string; type: string })[]
}

/** ScoreStore with piece records, saved patches, drafts and transcriptions
 * in SQL (each as JSON, so they have the same shape as on web) and score
 * files and a transcription's line crops in a vault, by hash.
 * What changes pieces or files runs one after another, as each takes several
 * steps: a file being cleaned up is never the one a piece just added needs,
 * and a slow change never brings a piece just deleted back. */
export function sqlScoreStore(db: SqlDatabase, vault: FileVault): ScoreStore {
  let ready: Promise<unknown> | undefined
  const open = () =>
    (ready ??= (async () => {
      await db.execute(
        'CREATE TABLE IF NOT EXISTS pieces (id TEXT PRIMARY KEY, record TEXT NOT NULL)',
      )
      await db.execute(
        'CREATE TABLE IF NOT EXISTS patches (piece TEXT NOT NULL, n INTEGER NOT NULL, patch TEXT NOT NULL, PRIMARY KEY (piece, n))',
      )
      await db.execute(
        'CREATE TABLE IF NOT EXISTS drafts (piece TEXT PRIMARY KEY, draft TEXT NOT NULL)',
      )
      await db.execute(
        'CREATE TABLE IF NOT EXISTS transcriptions (piece TEXT PRIMARY KEY, record TEXT NOT NULL)',
      )
    })())
  const save = (piece: Piece) =>
    db.execute('INSERT OR REPLACE INTO pieces (id, record) VALUES (?, ?)', [
      piece.id,
      JSON.stringify(piece),
    ])
  const stored = async (id: string) => {
    await open()
    const [row] = await db.select('SELECT record FROM pieces WHERE id = ?', [
      id,
    ])
    return row && (JSON.parse(row.record as string) as Piece)
  }
  /** A transcription as stored, once its crops are in the vault. */
  const keepCrops = async (
    transcription: Transcription,
  ): Promise<StoredTranscription> => ({
    ...transcription,
    lines: await Promise.all(
      transcription.lines.map(async ({ crop, ...line }) => {
        const data = await crop.arrayBuffer()
        const hash = await sha256(data)
        if (!(await vault.exists(hash))) await vault.write(hash, data)
        return { ...line, crop: hash, type: crop.type }
      }),
    ),
  })
  const readDraft = async (id: string) => {
    const [row] = await db.select('SELECT draft FROM drafts WHERE piece = ?', [
      id,
    ])
    return row && (JSON.parse(row.draft as string) as PieceDraft)
  }
  const readPatches = async (id: string, edits: number) => {
    const rows = await db.select(
      'SELECT patch FROM patches WHERE piece = ? ORDER BY n',
      [id],
    )
    // a patch written by an update whose record was not saved is not one
    return rows
      .slice(0, edits)
      .map((row) => JSON.parse(row.patch as string) as Patch)
  }
  /** Writes a piece's patches and draft in place of those it has. */
  const writeEdits = async (id: string, patches: Patch[], draft?: PieceDraft) => {
    await db.execute('DELETE FROM patches WHERE piece = ?', [id])
    for (const [n, patch] of patches.entries())
      await db.execute(
        'INSERT INTO patches (piece, n, patch) VALUES (?, ?, ?)',
        [id, String(n), JSON.stringify(patch)],
      )
    await db.execute('DELETE FROM drafts WHERE piece = ?', [id])
    if (draft)
      await db.execute('INSERT INTO drafts (piece, draft) VALUES (?, ?)', [
        id,
        JSON.stringify(draft),
      ])
  }
  let last: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const done = last.then(work)
    last = done.catch(() => undefined)
    return done
  }

  return {
    async add(file: ArrayBuffer, details: PieceDetails) {
      return inTurn(async () => {
        await open()
        const scoreHash = await sha256(file)
        // the file goes first, so a record never points to a missing file
        if (!(await vault.exists(scoreHash))) await vault.write(scoreHash, file)
        const piece = newPiece({ ...details, scoreHash })
        await save(piece)
        return piece
      })
    },
    async list() {
      await open()
      const rows = await db.select('SELECT record FROM pieces ORDER BY rowid')
      return rows
        .map((row) => JSON.parse(row.record as string) as Piece)
        .filter((p) => !p.deleted)
    },
    async get(id: string) {
      const piece = await stored(id)
      return piece?.deleted ? undefined : piece
    },
    file: (scoreHash: string) => vault.read(scoreHash),
    async update(id: string, changes: PieceChanges) {
      return inTurn(async () => {
        const { patch, ...details } = changes
        const piece = await stored(id)
        if (!piece || piece.deleted) throw new Error(`No piece ${id}`)
        // the patch goes first, so `edits` never counts a missing one
        if (patch)
          await db.execute(
            'INSERT OR REPLACE INTO patches (piece, n, patch) VALUES (?, ?, ?)',
            [id, String(piece.edits), JSON.stringify(patch)],
          )
        const updated = {
          ...piece,
          ...details,
          edits: piece.edits + (patch ? 1 : 0),
          updatedAt: changedAt(piece, changes),
        }
        await save(updated)
        return updated
      })
    },
    async replaceScore(id: string, score: PieceScore) {
      return inTurn(async () => {
        const { file, patches, draft, bars, source, facts } = score
        const before = await stored(id)
        const old = before && (await vault.read(before.scoreHash))
        if (!before || before.deleted || !old) throw new Error(`No piece ${id}`)
        const was: PieceScore = {
          file: old,
          patches: await readPatches(id, before.edits),
          draft: await readDraft(id),
          bars: before.bars,
          source: before.source,
          facts: before.facts,
        }
        // the file goes first, so a record never points to a missing one
        const scoreHash = await sha256(file)
        if (!(await vault.exists(scoreHash))) await vault.write(scoreHash, file)
        const piece: Piece = {
          ...before,
          bars,
          source,
          facts,
          scoreHash,
          edits: patches.length,
          updatedAt: changeTime(before),
        }
        await db.transaction(async () => {
          await writeEdits(id, patches, draft)
          await save(piece)
        })
        const rows = await db.select('SELECT record FROM pieces')
        if (
          !rows.some(
            (row) =>
              (JSON.parse(row.record as string) as Piece).scoreHash ===
              before.scoreHash,
          )
        )
          await vault.remove(before.scoreHash)
        return { piece, was }
      })
    },
    async patches(id: string) {
      return readPatches(id, (await stored(id))?.edits ?? 0)
    },
    async draft(id: string) {
      await open()
      return readDraft(id)
    },
    async saveDraft(id: string, draft: PieceDraft | undefined) {
      await open()
      if (draft)
        await db.execute(
          'INSERT OR REPLACE INTO drafts (piece, draft) VALUES (?, ?)',
          [id, JSON.stringify(draft)],
        )
      else await db.execute('DELETE FROM drafts WHERE piece = ?', [id])
    },
    async transcription(id: string) {
      await open()
      const [row] = await db.select(
        'SELECT record FROM transcriptions WHERE piece = ?',
        [id],
      )
      if (!row) return undefined
      const stored = JSON.parse(row.record as string) as StoredTranscription
      const lines = await Promise.all(
        stored.lines.map(async ({ crop, type, ...line }) => ({
          ...line,
          crop: new Blob([(await vault.read(crop)) ?? new ArrayBuffer(0)], { type }),
        })),
      )
      return { ...stored, lines }
    },
    async saveTranscription(id: string, transcription: Transcription) {
      return inTurn(async () => {
        await open()
        await db.execute(
          'INSERT OR REPLACE INTO transcriptions (piece, record) VALUES (?, ?)',
          [id, JSON.stringify(await keepCrops(transcription))],
        )
      })
    },
    async remove(id: string) {
      return inTurn(async () => {
        const piece = await stored(id)
        if (!piece || piece.deleted) return undefined
        const removed = {
          ...piece,
          deleted: true,
          updatedAt: changeTime(piece),
        }
        await save(removed)
        return removed
      })
    },
    async restore(id: string) {
      return inTurn(async () => {
        const piece = await stored(id)
        if (piece && !piece.deleted) return piece
        if (
          !piece ||
          !undoable(piece) ||
          !(await vault.exists(piece.scoreHash))
        )
          throw new Error(`Piece ${id} can't be brought back`)
        const restored = {
          ...piece,
          deleted: false,
          updatedAt: changeTime(piece),
        }
        await save(restored)
        return restored
      })
    },
    async cleanUp(gone: (piece: Piece) => boolean) {
      return inTurn(async () => {
        await open()
        const rows = await db.select('SELECT record FROM pieces')
        const { due, unused } = leftOver(
          rows.map((row) => JSON.parse(row.record as string) as Piece),
          gone,
        )
        // the files go first, so a clean-up cut short leaves the records
        // that name what is left, for the next one
        for (const hash of unused) await vault.remove(hash)
        const ids = new Set(due.map((p) => p.id))
        const read = (
          await db.select('SELECT piece, record FROM transcriptions')
        ).map((row) => ({
          piece: row.piece as string,
          hashes: (
            JSON.parse(row.record as string) as StoredTranscription
          ).lines.map((l) => l.crop),
        }))
        const used = new Set(
          read.filter((t) => !ids.has(t.piece)).flatMap((t) => t.hashes),
        )
        for (const t of read)
          if (ids.has(t.piece))
            for (const hash of t.hashes)
              if (!used.has(hash)) await vault.remove(hash)
        for (const id of ids)
          for (const table of ['patches', 'drafts', 'transcriptions'])
            await db.execute(`DELETE FROM ${table} WHERE piece = ?`, [id])
        return unused
      })
    },
    async bringIn(backup: WholePiece, file: ArrayBuffer) {
      return inTurn(async () => {
        const { id, scoreHash } = backup.piece
        await open()
        // the files go first, so a record never points to a missing one
        if (!(await vault.exists(scoreHash))) await vault.write(scoreHash, file)
        const transcription =
          backup.transcription && (await keepCrops(backup.transcription))
        let result: BroughtIn = 'kept'
        await db.transaction(async () => {
          const piece = await stored(id)
          const kept = pieceToKeep(
            piece && {
              piece,
              patches: await readPatches(id, piece.edits),
              draft: await readDraft(id),
            },
            backup,
          )
          result = kept.result
          const { whole } = kept
          // a piece that stays gets back what it lacks
          if (transcription)
            await db.execute(
              `INSERT OR ${whole ? 'REPLACE' : 'IGNORE'} INTO transcriptions (piece, record) VALUES (?, ?)`,
              [id, JSON.stringify(transcription)],
            )
          if (!whole) return
          await writeEdits(id, whole.patches, whole.draft)
          await save(whole.piece)
        })
        return result
      })
    },
  }
}
