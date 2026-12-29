// Reads open score files for the Shared catalogue, one JSON line each: what
// the score states (key, time, measures), a level estimated from its notes,
// a sketch of its tune (to tell versions of one piece apart) and its opening
// measures as a small MusicXML file. Run by hand, see README.md.
//
// jiti read.ts <list.json> <out.jsonl> <shard> <shards>
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { demands } from '../../packages/core/src/level'
import { loadScore } from '../../packages/engine/src/index'
import { minorOrMajor, opening, plays, tune } from './facts'

const require = createRequire(new URL('../../packages/platform-web/package.json', import.meta.url))
const { unzipSync } = require('fflate')
const { VerovioToolkit, enableLog } = await import(require.resolve('verovio/esm'))
const createVerovioModule = (await import(require.resolve('verovio/wasm'))).default
const fresh = async () => {
  const module = await createVerovioModule()
  enableLog(0, module)
  return new VerovioToolkit(module)
}

const [list, out, shard, shards] = process.argv.slice(2)
const files: { id: string; path: string }[] = JSON.parse(readFileSync(list!, 'utf8'))
let tk = await fresh()
writeFileSync(out!, '')
let n = 0
for (const [i, { id, path }] of files.entries()) {
  if (i % Number(shards) !== Number(shard)) continue
  try {
    const bytes = readFileSync(path)
    const zip = unzipSync(bytes, {
      filter: (f: { name: string; originalSize: number }) => f.originalSize < 40e6,
    })
    const container = new TextDecoder().decode(zip['META-INF/container.xml'])
    const root = container.match(/full-path="([^"]+)"/)![1]!
    const xml = new TextDecoder().decode(zip[root])
    const score = loadScore(tk as never, new TextEncoder().encode(xml).buffer as ArrayBuffer)
    const { notes, measures, durationMs } = score.playback
    if (measures.length < 4 || notes.length < 12) throw new Error('too short')
    if (!plays(score.playback)) throw new Error('its times are broken')
    // the opening must load on its own
    const start = opening(xml, measures)
    if (!loadScore(tk as never, new TextEncoder().encode(start).buffer as ArrayBuffer).playback.notes.length)
      throw new Error('no notes in its opening')
    appendFileSync(
      out!,
      `${JSON.stringify({
        id,
        title: score.title,
        composer: score.composer,
        key: minorOrMajor(score.key, notes),
        time: score.meter,
        bars: new Set(measures.map((m) => m.id)).size,
        notes: notes.length,
        durationMs,
        parts: score.parts.join(' '),
        demands: demands(notes, new Set(measures.map((m) => m.id)).size),
        tune: tune(notes),
        opening: start,
      })}\n`,
    )
  } catch (error) {
    appendFileSync(out!, `${JSON.stringify({ id, error: String(error).slice(0, 200) })}\n`)
    // a score that crashes Verovio can leave it broken
    if (!/too short/.test(String(error))) tk = await fresh()
  }
  if (++n % 100 === 0) console.log(shard, n)
}
