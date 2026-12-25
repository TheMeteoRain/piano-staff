import type { DrillResult } from '../drill-result'

/** Finished drill rounds, kept on the device. */
export interface DrillResults {
  add(result: DrillResult): Promise<void>
  /** Every stored result, oldest first; deleted ones are left out. */
  list(): Promise<DrillResult[]>
}
