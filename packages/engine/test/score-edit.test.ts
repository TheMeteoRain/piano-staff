import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'
import type { LoadedScore } from '@piano-staff/core'
import {
  applyPatches,
  readMusicXml,
  writeMeasureXml,
  writeMusicXml,
  type Patch,
} from '@piano-staff/core/score-edit'
import type { VerovioToolkit as Toolkit } from '../src/toolkit'
import { loadScore } from '../src'
import { mxlText } from './unzip'

let tk: Toolkit
beforeAll(async () => {
  tk = new VerovioToolkit(await createVerovioModule())
})

const source = (url: URL) => {
  const b = readFileSync(url)
  const buffer = b.buffer.slice(
    b.byteOffset,
    b.byteOffset + b.byteLength,
  ) as ArrayBuffer
  return url.pathname.endsWith('.mxl') ? mxlText(buffer) : b.toString('utf8')
}
const load = (xml: string) =>
  loadScore(tk, new TextEncoder().encode(xml).buffer as ArrayBuffer)

// what is heard and where bars are, without the ids that change per load
function heard(score: LoadedScore) {
  const ms = (t: number) => Math.round(t)
  return {
    parts: score.parts,
    bars: score.playback.measures.length,
    notes: score.playback.notes
      .map((n) => `${ms(n.timeMs)} ${n.pitch} ${ms(n.durationMs)} ${n.part}`)
      .sort(),
  }
}

const ENGINE = new URL('./fixtures/', import.meta.url)
const FIXTURES = [
  new URL('schumann-op25-18-venetianische-lieder-2.mxl', ENGINE),
  new URL('schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml', ENGINE),
  new URL('brahms-op19-2-scheiden-und-meiden.mxl', ENGINE),
  new URL('mozart-k331-1.musicxml', ENGINE),
  new URL('chopin-prelude-20.musicxml', ENGINE),
  new URL('beethoven-op49-2.musicxml', ENGINE),
]

describe.each(FIXTURES.map((u) => [u.pathname.split('/fixtures/')[1]!, u]))(
  'round trip %s',
  (_, url) => {
    let original: string
    let written: string
    beforeAll(() => {
      original = source(url)
      written = writeMusicXml(readMusicXml(original))
    })

    it('plays the same notes, bars and parts', () => {
      expect(heard(load(written))).toEqual(heard(load(original)))
    })

    it('engraves the same elements (ids and divisions aside)', () => {
      const engraved = (xml: string) => {
        load(xml)
        return tk
          .getMEI()
          .replace(/ (xml:id|startid|endid|plist|ppq|dur\.ppq)="[^"]*"/g, '')
          .replace(/<application\b[\s\S]*?<\/application>/, '')
          .split('\n')
          .map((l) => l.trim())
          .sort()
      }
      expect(engraved(written)).toEqual(engraved(original))
    })

    it('writes the same text when what it wrote is read again', () => {
      expect(writeMusicXml(readMusicXml(written))).toBe(written)
    })

    it('stores every measure in a patch and reads it back the same', () => {
      const score = readMusicXml(original)
      // every measure replaced by itself, as a patch holds it
      const patch: Patch = score.parts.flatMap((p) =>
        p.measures.map((m) => {
          const xml = writeMeasureXml(m)
          return { op: 'replace' as const, part: p.id, id: m.id, from: xml, to: xml }
        }),
      )
      const back = applyPatches(score, [JSON.parse(JSON.stringify(patch)) as Patch])
      expect(writeMusicXml(back)).toBe(writeMusicXml(score))
    })
  },
)
