// Development only, loaded on demand (model/photos.ts): records one photo
// import from its start to its outcome, then sends it to this PC: the
// files to the dev server's capture folder, the timings and attributes to
// OpenTelemetry. Sending is fire and forget; nothing is retried or queued.
import type { BarOff, PhotoReading, ReadingStep, ReadLine } from '@piano-staff/core'
import { captureId, captureManifest, type CaptureOutcome, type CaptureSession } from './capture-manifest'
import { recordImport } from './telemetry'

const ENDPOINT = '/__dev/import-capture'

type Open = Pick<CaptureSession, 'id' | 'startedAt' | 'photos' | 'pdfs' | 'steps' | 'reading' | 'preview'>
let open: Open | undefined

/** A reading of these photos (and PDF pages) began; an open one before it
 * ends here. `pdfs` are the PDFs the pages came from, with every page. */
export function began(photos: CaptureSession['photos'], pdfs: CaptureSession['pdfs'] = []) {
  if (open) ended(open.reading ? 'cancelled' : 'stopped')
  const now = Date.now()
  open = { id: captureId(now), startedAt: now, photos, pdfs, steps: [] }
}

/** The reading moved on to a step (of a photo). */
export function stepped(step: ReadingStep, photo?: number) {
  if (!open) return
  const last = open.steps[open.steps.length - 1]
  if (last && last.step === step && last.photo === photo) return
  const now = Date.now()
  if (last) last.end = now
  if (step !== 'ready') open.steps.push({ step, ...(photo ? { photo } : {}), start: now, end: now })
}

export function read(reading: PhotoReading) {
  if (open) open.reading = reading
}

export function previewed(bars: BarOff[], unsure: ReadLine[]) {
  if (open) open.preview = { bars, unsure }
}

/** The import's outcome is known: send what was recorded. */
export function ended(outcome: CaptureOutcome, extra: { error?: unknown; added?: CaptureSession['added'] } = {}) {
  if (!open) return
  const session = {
    ...open,
    endedAt: Date.now(),
    outcome,
    ...(extra.error !== undefined ? { error: extra.error instanceof Error ? extra.error.message : String(extra.error) } : {}),
    ...(extra.added ? { added: extra.added } : {}),
  }
  open = undefined
  void send(session)
}

/** Where the dev server saves captures (rejects without a dev server). */
export async function folder(): Promise<string> {
  const res = await fetch(ENDPOINT)
  if (!res.ok) throw new Error(`no capture folder (${res.status})`)
  return ((await res.json()) as { dir: string }).dir
}

let appVersion: Promise<string> | undefined

async function send(partial: Omit<CaptureSession, 'traceId' | 'device' | 'appVersion'>) {
  try {
    appVersion ??= fetch('/version.json')
      .then((r) => r.json() as Promise<{ version?: string }>)
      .then((v) => v.version ?? 'unknown')
      .catch(() => 'unknown')
    const nav = navigator as Navigator & { deviceMemory?: number }
    const facts = {
      device: {
        userAgent: nav.userAgent,
        ...(nav.hardwareConcurrency ? { cores: nav.hardwareConcurrency } : {}),
        ...(nav.deviceMemory ? { memory: nav.deviceMemory } : {}),
        screen: { width: screen.width, height: screen.height, pixelRatio: devicePixelRatio },
      },
      appVersion: await appVersion,
    }
    const traceId = recordImport({ ...partial, ...facts })
    const { manifest, files } = captureManifest({ ...partial, ...facts, traceId })
    const form = new FormData()
    form.set('manifest', JSON.stringify(manifest, null, 1))
    for (const { path, blob } of files) form.set(path, blob)
    await fetch(ENDPOINT, { method: 'POST', body: form })
  } catch {
    // a capture that can't be sent is dropped; the import is unaffected
  }
}
