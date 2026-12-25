// Exporting pieces, kept at app level rather than in the sheet: exporting
// several pieces goes on while the learner closes the sheet and uses the
// app, and the Library follows it. The export itself is core's.
import { ref, shallowRef } from 'nativescript-vue'
import {
  exportPieces as exportJob,
  type ExportFormat,
  type ExportJob,
  type ExportJobSlot,
  type PageImageType,
  type Piece,
  type ScoreExporter,
  type ScoreStore,
} from '@piano-staff/core'
import { exportedFile } from '@piano-staff/core/score-edit'

const job = shallowRef<ExportJob>()
const slot: ExportJobSlot = {
  get: () => job.value,
  set: (next) => (job.value = next),
}
/** whether the export sheet is open; closed, the Library shows the job */
const sheetOpen = ref(false)
/** the pieces the sheet exports */
const request = shallowRef<Piece[]>([])

/** The export under way or last finished (until the next one starts or
 * it is dismissed). */
export const useExportJob = () => job
export const useExportSheet = () => sheetOpen
export const useExportRequest = () => request

/** Opens the export sheet for pieces; while several pieces export, it
 * shows that export instead. */
export function openExport(pieces: Piece[]) {
  if (job.value?.status !== 'exporting') request.value = pieces
  sheetOpen.value = true
}

/** Forgets a finished export. */
export function dismissExport() {
  if (job.value?.status !== 'exporting') job.value = undefined
}

/** Stops the export: the piece being made finishes, nothing is saved. */
export function stopExport() {
  job.value = undefined
}

/** Exports pieces in the formats (core's exportPieces), each as it is
 * practised (without the empty measures at its end), with the names the
 * learner gave it. */
export function exportPieces(
  {
    scores,
    exporter,
  }: { scores: Pick<ScoreStore, 'file' | 'patches'>; exporter: ScoreExporter },
  pieces: Piece[],
  formats: ExportFormat[],
  image: PageImageType,
  options: { share?: boolean } = {},
): Promise<ExportJob> {
  return exportJob(
    {
      exporter,
      file: (piece) => exportedFile(piece, { scores, exporter }),
      job: slot,
    },
    pieces,
    formats,
    image,
    options,
  )
}
