import { describe, expect, it } from 'vitest'
import { NoMusicFound, type PhotoReader, type ReadingProgress, type ReadingStep } from '@piano-staff/core'

const STEPS: ReadingStep[] = ['photos', 'lines', 'straighten', 'notes', 'checking', 'ready']

/** Behaviour every PhotoReader adapter must share; run it in each adapter's
 * tests. `make` returns a reader nobody is signed in to, a photo
 * of printed music (every line whole) and a photo with no music. */
export function photoReaderContract(
  name: string,
  make: () => { reader: PhotoReader; music: Blob; blank: Blob },
  timeout = 5_000,
) {
  describe(`${name} meets the PhotoReader contract`, () => {
    it('offers its Maestros, one of them the default', () => {
      const { reader } = make()
      expect(reader.maestros.length).toBeGreaterThan(0)
      expect(reader.maestros.filter((m) => m.isDefault)).toHaveLength(1)
      for (const m of reader.maestros) expect(m.bestFor).toMatch(/^Best /)
    })

    it('reads only once someone is signed in', async () => {
      const { reader, music } = make()
      expect(reader.signedIn()).toBe(false)
      await expect(reader.read(reader.maestros[0]!.number, [music], () => {})).rejects.toThrow('Not signed in')
      await reader.signIn()
      expect(reader.signedIn()).toBe(true)
    }, timeout)

    it('finds whole lines in a photo of music, and none in a blank one', async () => {
      const { reader, music, blank } = make()
      await reader.signIn()
      const found = await reader.check(music)
      expect(found.lines.length).toBeGreaterThan(0)
      for (const line of found.lines) expect(line.corners).toHaveLength(4)
      expect(await reader.check(blank)).toEqual({ lines: [], warning: 'no-music' })
    }, timeout)

    it('reads photos into one piece, step by step', async () => {
      const { reader, music } = make()
      await reader.signIn()
      const progress: ReadingProgress[] = []
      const reading = await reader.read(reader.maestros[0]!.number, [music], (p) => progress.push(p))
      expect(reading.musicxml).toContain('<score-partwise')
      expect(reading.lines.length).toBeGreaterThan(0)
      for (const line of reading.lines) {
        expect(line.bars[0]).toBeLessThanOrEqual(line.bars[1])
        expect(line.crop.size).toBeGreaterThan(0)
        if (line.confidence !== undefined) {
          expect(line.confidence).toBeGreaterThanOrEqual(0)
          expect(line.confidence).toBeLessThanOrEqual(1)
        }
      }
      for (let k = 1; k < progress.length; k++) {
        expect(STEPS.indexOf(progress[k]!.step)).toBeGreaterThanOrEqual(STEPS.indexOf(progress[k - 1]!.step))
        expect(progress[k]!.share).toBeGreaterThanOrEqual(progress[k - 1]!.share)
      }
      expect(progress.at(-1)).toMatchObject({ step: 'ready', share: 1 })
    }, timeout)

    it('reports what the reading view counts: lines once found, measures as read, checks once verified', async () => {
      const { reader, music } = make()
      await reader.signIn()
      const progress: ReadingProgress[] = []
      await reader.read(reader.maestros[0]!.number, [music], (p) => progress.push(p))
      const at = (step: ReadingStep) => progress.findIndex((p) => p.step === step)
      // the lines are found while detecting, with the photo's pages
      const found = progress.find((p) => p.seen?.[0]?.lines.length)!
      expect(found.step).toBe('lines')
      expect(found.seen![0]!.pages).toBeGreaterThan(0)
      for (const line of found.seen![0]!.lines) expect(line.measures).toBe(0)
      expect(progress.slice(0, at('lines')).every((p) => !p.seen)).toBe(true)
      // transcribing: the line being read, and its measures as they come back, before the line ends
      const notes = progress.filter((p) => p.step === 'notes')
      const lines = found.seen![0]!.lines.length
      for (let n = 1; n <= lines; n++) {
        const of = notes.filter((p) => p.line === n).map((p) => p.seen![0]!.lines[n - 1]!)
        expect(of.length).toBeGreaterThan(0)
        expect(of.filter((l) => l.measures > 0 && !l.done).length).toBeGreaterThan(0)
        for (let k = 1; k < of.length; k++) expect(of[k]!.measures).toBeGreaterThanOrEqual(of[k - 1]!.measures)
        // nothing ahead is reported: later lines have no measures yet
        for (const p of notes.filter((q) => q.line === n))
          for (const later of p.seen![0]!.lines.slice(n)) expect(later.measures).toBe(0)
      }
      // checks only while verifying, then every line is read and checked
      expect(progress.slice(0, at('checking')).every((p) => p.seen?.[0]?.lines.every((l) => !l.off) ?? true)).toBe(true)
      const last = progress.at(-1)!
      expect(last.line).toBeUndefined()
      for (const l of last.seen![0]!.lines) {
        expect(l.done).toBe(true)
        expect(l.repeated || Array.isArray(l.off)).toBe(true)
      }
    }, timeout)

    it('leaves out lines the photo before already held', async () => {
      const { reader, music } = make()
      await reader.signIn()
      const reading = await reader.read(reader.maestros[0]!.number, [music, music], () => {})
      expect(reading.repeated).toBeGreaterThan(0)
    }, timeout)

    it('rejects photos with no whole line of music', async () => {
      const { reader, blank } = make()
      await reader.signIn()
      await expect(reader.read(reader.maestros[0]!.number, [blank], () => {})).rejects.toBeInstanceOf(NoMusicFound)
    }, timeout)

    it('stops reading when aborted', async () => {
      const { reader, music } = make()
      await reader.signIn()
      const control = new AbortController()
      control.abort()
      await expect(reader.read(reader.maestros[0]!.number, [music], () => {}, control.signal)).rejects.toMatchObject({ name: 'AbortError' })
    }, timeout)
  })
}
