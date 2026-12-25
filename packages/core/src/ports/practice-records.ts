import type { PracticeRecord } from '../practice-record'

/** Where the learner left each piece, kept on the device. */
export interface PracticeRecords {
  /** The piece's record, if it has been practised (and not deleted). */
  get(pieceId: string): Promise<PracticeRecord | undefined>
  /** Saves the piece's record, replacing the one before. */
  save(record: PracticeRecord): Promise<void>
  /** Every record, most recently practised first; deleted ones are left
   * out. */
  list(): Promise<PracticeRecord[]>
}
