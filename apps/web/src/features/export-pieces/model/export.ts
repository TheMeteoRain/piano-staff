// Exporting pieces, kept at app level rather than in the dialog: exporting
// several pieces goes on while the learner closes the dialog and uses the
// app, and the Library follows it. The export itself is core's.
import { ref, shallowRef } from 'vue'
import {
  exportPieces as exportJob,
  shareReady as shareJob,
  type CountUsage,
  type ExportFormat,
  type ExportJob,
  type ExportJobSlot,
  type PageImageType,
  type Piece,
  type ScoreExporter,
  type ScoreStore,
} from '@piano-staff/core'
import { exportedFile } from '@piano-staff/core/score-edit'

export type { ExportFailure, ExportJob } from '@piano-staff/core'

const job = shallowRef<ExportJob>()
const slot: ExportJobSlot = {
  get: () => job.value,
  set: (next) => (job.value = next),
}
/** whether the export dialog is open; closed, the Library shows the job */
const dialogOpen = ref(false)
/** the pieces the dialog exports */
const request = shallowRef<Piece[]>([])

/** The export under way or last finished (until the next one starts or
 * it is dismissed). */
export const useExportJob = () => job
export const useExportDialog = () => dialogOpen
export const useExportRequest = () => request

/** Opens the export dialog for pieces; while several pieces export, it
 * shows that export instead. */
export function openExport(pieces: Piece[]) {
  if (job.value?.status !== 'exporting') request.value = pieces
  dialogOpen.value = true
}

/** Forgets a finished export. */
export function dismissExport() {
  if (job.value?.status !== 'exporting') job.value = undefined
}

/** Stops the export: the piece being made finishes, nothing downloads. */
export function stopExport() {
  job.value = undefined
}

/** Exports pieces in the formats (core's exportPieces), each as it is
 * practised (without the empty measures at its end), with the names the
 * learner gave it. */
export async function exportPieces(
  {
    scores,
    exporter,
    countUsage,
  }: {
    scores: Pick<ScoreStore, 'file' | 'patches'>
    exporter: ScoreExporter
    countUsage: CountUsage
  },
  pieces: Piece[],
  formats: ExportFormat[],
  image: PageImageType,
  options: { today?: Date; share?: boolean } = {},
): Promise<ExportJob> {
  const done = await exportJob(
    {
      exporter,
      file: (piece) =>
        exportedFile(piece, { scores, exporter }),
      job: slot,
    },
    pieces,
    formats,
    image,
    options,
  )
  if (done.saved || done.ready)
    for (const format of formats)
      if (done.failures.filter((f) => f.format === format).length < pieces.length)
        countUsage('exported', format)
  return done
}

/** Shares the `ready` file on a fresh tap, or downloads it with
 * `download` (core's shareReady). */
export const shareReady = (
  exporter: ScoreExporter,
  options: { download?: boolean } = {},
) => shareJob(exporter, slot, options)
