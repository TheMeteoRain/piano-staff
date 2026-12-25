import type { ExportFormat, ScoreExporter } from '@piano-staff/core'
import { standIns } from '@/shared/lib/development-tools'

/** localStorage key of the development switch: JSON `{ fail?: formats,
 * delayMs?: number }`. e2e/export.spec.ts sets it. */
export const FAKE_EXPORT_KEY = 'dev:fake-export'

function switchOptions(): { fail?: ExportFormat[]; delayMs?: number } | undefined {
  try {
    const raw = localStorage.getItem(FAKE_EXPORT_KEY)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

/** Where stand-ins are allowed and with the switch set, the exporter fails the
 * formats named in `fail` and waits `delayMs` before each file, so the
 * failure and progress states can be seen; otherwise the exporter as is.
 * The switch is read for each file, so a test can clear it to try again. */
export function switchedScoreExporter(exporter: ScoreExporter): ScoreExporter {
  if (!standIns) return exporter
  return {
    ...exporter,
    async export(file, format, o) {
      const options = switchOptions()
      if (options) {
        await new Promise((done) => setTimeout(done, options.delayMs ?? 0))
        if (options.fail?.includes(format))
          throw new Error(`Development switch: ${format} fails`)
      }
      return exporter.export(file, format, o)
    },
  }
}
