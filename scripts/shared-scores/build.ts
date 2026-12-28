// Packs the Shared catalogue the backend serves from what read.ts read:
// catalogue.json (every piece, what the app lists and searches), openings.bin
// (each score's first measures, deflated) and scores.bin (each score's .mxl),
// read a slice at a time. Run by hand, see README.md.
//
// jiti build.ts <folder of the collections> <facts.jsonl>...
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fold } from '../../packages/core/src/browse'
import { scoreKeys } from '../../packages/core/src/keys'
import { level } from '../../packages/core/src/level'
import { cleanTitle, dates, fingerprint, group, setTitle, versionName, type Entry } from './catalogue'

const require = createRequire(new URL('../../packages/platform-web/package.json', import.meta.url))
const { deflateSync, strToU8, unzipSync, zipSync } = require('fflate')

const [root, ...facts] = process.argv.slice(2)
const out = new URL('../../data/shared/', import.meta.url)

interface Fact {
  id: string
  error?: string
  title: string
  key?: string
  time?: string
  bars: number
  demands: number[]
  tune: number[]
  opening: string
}
// scores whose music, arrangement or words are still in copyright, by whom
const LEFT_OUT = JSON.parse(readFileSync(new URL('left-out.json', import.meta.url), 'utf8')) as Record<string, string>
const read = new Map<string, Fact>()
for (const file of facts)
  for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    const fact: Fact = JSON.parse(line)
    if (!fact.error) read.set(fact.id, fact)
  }
const paths = new Map<string, string>(
  JSON.parse(readFileSync(`${root}/list.json`, 'utf8')).map((f: { id: string; path: string }) => [f.id, f.path]),
)

// the style each composer of the piano scores is known for
const STYLES: Record<string, string> = {}
const styled = (style: string, names: string) =>
  names.split(', ').forEach((n) => (STYLES[n] = style))
styled('Baroque', 'Johann Sebastian Bach, George Frideric Handel, Henry Purcell, Johann Pachelbel, Orlando Gibbons, Antonio Vivaldi, Domenico Scarlatti, Jean-Philippe Rameau, Georg Philipp Telemann, François Couperin')
styled('Classical', 'Ludwig van Beethoven, Wolfgang Amadeus Mozart, Joseph Haydn, Muzio Clementi, Friedrich Kuhlau, Anton Diabelli, Johann Baptist Cramer, Johann Nepomuk Hummel, Antonio Soler')
styled('Études', 'Carl Czerny, Henry Lemoine, Friedrich Burgmüller, Jean-Baptiste Duvernoy, Cornelius Gurlitt, Stephen Heller')
styled('Impressionist', 'Claude Debussy, Maurice Ravel, Erik Satie')
styled('Ragtime', 'Scott Joplin')
styled('Early modern', 'Sergei Rachmaninoff, Alexander Scriabin, Gustav Holst, Manuel de Falla, Ernesto Nazareth')

const entries: Entry[] = []
const facet = (f: Fact) => ({ id: f.id, key: f.key, time: f.time, bars: f.bars, level: level(f.demands), tune: f.tune })

// Keyframe: solo piano scores of PDMX. Those hardly anyone kept are often
// exercises or filed under the wrong composer, so they stay out
for (const p of JSON.parse(readFileSync(`${root}/keyframe/index.json`, 'utf8')).pieces) {
  const f = read.get(`k:${p.id}`)
  if (!f || LEFT_OUT[f.id] || (p.favorites < 2 && p.rank < 3)) continue
  entries.push({
    ...facet(f),
    title: setTitle(p.title),
    subtitle: cleanTitle(p.subtitle),
    composer: p.composer,
    style: STYLES[p.composer] ?? 'Romantic',
    also: p.nicknames,
    known: p.favorites,
    from: 'pdmx',
  })
}

// Lieder: composers who died before 1931, each file in
// <composer>/<set or _>/<number and title>/
const died = new Map<string, { name: string; year: number }>()
{
  let c: Record<string, string> = {}
  for (const line of readFileSync(`${root}/lieder/data/composers.yaml`, 'utf8').split('\n')) {
    if (/^\S/.test(line)) c = {}
    const m = line.match(/^ {2}(path|name|died): (.*)/)
    if (m) c[m[1]!] = m[2]!.replace(/^'|'$/g, '')
    if (c.path && c.name && c.died) died.set(c.path, { name: c.name, year: Number(c.died) })
  }
}
const songs = new Map<string, number>()
const plain = (text: string) => fold(text).replace(/[^a-z0-9]/g, '')
for (const f of [...read.values()].filter((r) => r.id.startsWith('l:'))) {
  const [composer, set, song] = f.id.slice(2).split('/') as [string, string, string]
  const by = died.get(composer)
  if (!by || !(by.year < 1931)) continue
  const id = `l:${f.id.split('/').pop()!.replace('.mxl', '')}`
  if (LEFT_OUT[id]) continue
  songs.set(by.name, (songs.get(by.name) ?? 0) + 1)
  const named = cleanTitle(song.replace(/^\d+[a-z]?_/, ''))
  const own = cleanTitle(f.title ?? '')
  entries.push({
    ...facet(f),
    id,
    // the score's own title keeps the marks a folder name can't
    title: plain(own) === plain(named) ? own : named,
    subtitle: set === '_' ? '' : cleanTitle(set),
    composer: by.name,
    style: 'Art song',
    also: [],
    known: 0,
    from: 'lieder',
  })
  paths.set(id, paths.get(f.id)!)
  read.set(id, f)
}
for (const e of entries)
  if (e.from === 'lieder') e.known = Math.sqrt(songs.get(e.composer)!)

// well-known tunes with no one composer
const FOLK = JSON.parse(readFileSync(new URL('folk.json', import.meta.url), 'utf8')) as Record<string, string>
for (const f of read.values())
  if (FOLK[f.id])
    entries.push({
      ...facet(f), title: FOLK[f.id]!, subtitle: '', composer: 'Traditional', style: 'Folk', also: [], known: 100, from: 'pdmx',
    })

const chunks: Record<'openings' | 'scores', Uint8Array[]> = { openings: [], scores: [] }
const ends = { openings: 0, scores: 0 }
function pack(into: 'openings' | 'scores', bytes: Uint8Array) {
  chunks[into].push(bytes)
  const at = ends[into]
  ends[into] += bytes.length
  return [at, bytes.length]
}
/** The MusicXML in a score's file. */
function scoreIn(path: string): Uint8Array {
  const zip = unzipSync(readFileSync(path))
  const container = new TextDecoder().decode(zip['META-INF/container.xml'])
  return zip[container.match(/full-path="([^"]+)"/)![1]!]
}
/** The score alone, without the pictures and settings some files carry. */
function slim(path: string): Uint8Array {
  const xml = '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>'
  // fflate writes the local time: made from local parts, the bytes (and so the
  // fingerprints) are the same in every time zone
  return zipSync({ 'META-INF/container.xml': strToU8(xml), 'score.xml': scoreIn(path) }, { level: 9, mtime: new Date(2026, 0, 1, 2) })
}

const last = new URL('catalogue.json', out)
const dateOf = dates(
  existsSync(last) ? JSON.parse(readFileSync(last, 'utf8')) : undefined,
  Math.floor(Date.now() / 1000),
)
const groups = group(entries)
// pieces of the same title and composer (movements, songs of a set) say what
// sets them apart
const titled = (e: Entry) => `${e.composer} ${plain(e.title)}`
const times = new Map<string, number>()
for (const [first] of groups) times.set(titled(first!), (times.get(titled(first!)) ?? 0) + 1)
const pieces = groups.map((g) => {
  const [first] = g
  // an arrangement's or the work's own name says nothing about which part it is
  const named = versionName(first!, first!.title)
  const work = plain(first!.title.split(/,| Op\. | No\. /)[0]!)
  const apart =
    times.get(titled(first!))! > 1 && !plain(named).includes(work) && !/easy|simpl|arr|transc|piano/i.test(named) ? named : ''
  const title = apart ? `${first!.title}: ${apart}` : first!.title
  // the key it starts in, then those it changes to
  const later = scoreKeys(new TextDecoder().decode(scoreIn(paths.get(first!.id)!))).slice(1)
  const keys = [...new Set([first!.key, ...later].filter(Boolean))]
  const versions = g.map((e) => {
    const name = versionName(e, title)
    const score = slim(paths.get(e.id)!)
    const hash = fingerprint(score)
    return [
      e.id, e.level, e.bars, e.from,
      ...pack('openings', deflateSync(strToU8(read.get(e.id)!.opening), { level: 9 })),
      ...pack('scores', score),
      name, hash, dateOf(e.id, hash),
    ]
  })
  return [
    title, first!.composer, first!.style, keys.join(', '), first!.time ?? '',
    [...new Set(g.flatMap((e) => e.also))], versions,
  ]
})

mkdirSync(out, { recursive: true })
// named by what they hold, so a kept list never points into other files
const files = Object.fromEntries(
  (['openings', 'scores'] as const).map((name) => {
    const bytes = Buffer.concat(chunks[name])
    const file = `${name}.${fingerprint(bytes)}.bin`
    writeFileSync(new URL(file, out), bytes)
    return [name, file]
  }),
)
writeFileSync(last, `${JSON.stringify({ version: 1, files, pieces })}\n`)
for (const old of readdirSync(out))
  if (/^(openings|scores)\.\w+\.bin$/.test(old) && !Object.values(files).includes(old)) unlinkSync(new URL(old, out))
console.log(`${entries.length} scores of ${pieces.length} pieces; openings ${(ends.openings / 1e6).toFixed(1)} MB, scores ${(ends.scores / 1e6).toFixed(1)} MB`)
