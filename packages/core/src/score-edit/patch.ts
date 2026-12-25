// An edit stored as the measures it changed, not the command that changed
// them: a measure replaced, measures inserted or deleted, the score's header
// replaced. Measure numbers aren't stored: after an insert or a delete the
// measures after it are numbered again (numberedFrom), as the edits do. Each change holds what was there before as well, so a patch can
// be reversed. Measures are MusicXML (writeMeasureXml), so applying a patch
// never depends on how the edits are written in any version of the app.

import {
  numberedFrom,
  type EditMeasure,
  type EditPart,
  type EditScore,
} from './model'
import { readMeasureXml } from './musicxml-read'
import { writeMeasureXml } from './musicxml-write'
import { parseXml, serializeXml } from './xml'

export type Change =
  /** the measure `id` of the part `part`, written `from`, is now `to` */
  | { op: 'replace'; part: string; id: string; from: string; to: string }
  /** measures put in at index `at` of the part */
  | { op: 'insert'; part: string; at: number; measures: string[] }
  /** the measures at index `at` of the part taken out */
  | { op: 'delete'; part: string; at: number; measures: string[] }
  /** score-partwise's children before the parts (work, identification,
   * defaults, credits, part-list), each as XML */
  | { op: 'header'; from: string[]; to: string[] }

/** One edit: its changes, applied in order. Plain JSON. */
export type Patch = Change[]

// measures shared by both scores are the same object and need no writing
const written = new WeakMap<EditMeasure, string>()
function xmlOf(measure: EditMeasure) {
  let xml = written.get(measure)
  if (xml === undefined) written.set(measure, (xml = writeMeasureXml(measure)))
  return xml
}

/** The indexes in `list` where a run of measures `pick` takes starts, with
 * the run. */
function runs(list: EditMeasure[], pick: (m: EditMeasure) => boolean) {
  const found: { at: number; measures: EditMeasure[] }[] = []
  list.forEach((m, i) => {
    if (!pick(m)) return
    const last = found.at(-1)
    if (last && last.at + last.measures.length === i) last.measures.push(m)
    else found.push({ at: i, measures: [m] })
  })
  return found
}

function diffPart(before: EditPart, after: EditPart): Change[] {
  const part = after.id
  const inAfter = new Set(after.measures.map((m) => m.id))
  const inBefore = new Set(before.measures.map((m) => m.id))
  const kept = before.measures.filter((m) => inAfter.has(m.id))
  const keptAfter = after.measures.filter((m) => inBefore.has(m.id))
  // measures that changed places: the part is written again whole
  if (kept.some((m, i) => m.id !== keptAfter[i]!.id))
    return [
      { op: 'delete', part, at: 0, measures: before.measures.map(xmlOf) },
      { op: 'insert', part, at: 0, measures: after.measures.map(xmlOf) },
    ]
  const changes: Change[] = []
  // deleted from the last, so the indexes before them hold
  for (const run of runs(before.measures, (m) => !inAfter.has(m.id)).reverse())
    changes.push({ op: 'delete', part, at: run.at, measures: run.measures.map(xmlOf) })
  kept.forEach((m, i) => {
    const now = keptAfter[i]!
    if (m === now) return
    const from = xmlOf(m)
    const to = xmlOf(now)
    if (from !== to) changes.push({ op: 'replace', part, id: m.id, from, to })
  })
  // inserted from the first: what comes before each is in place by then
  for (const run of runs(after.measures, (m) => !inBefore.has(m.id)))
    changes.push({ op: 'insert', part, at: run.at, measures: run.measures.map(xmlOf) })
  return changes
}

/** The patch that turns `before` into `after` (two versions of one score,
 * with the same parts); empty when they write the same MusicXML. */
export function diffScore(before: EditScore, after: EditScore): Patch {
  const changes: Change[] = []
  if (before.header !== after.header) {
    const from = before.header.map((e) => serializeXml(e))
    const to = after.header.map((e) => serializeXml(e))
    if (from.join('\n') !== to.join('\n'))
      changes.push({ op: 'header', from, to })
  }
  if (before.parts.map((p) => p.id).join() !== after.parts.map((p) => p.id).join())
    throw new Error('A patch cannot add or remove parts')
  before.parts.forEach((p, i) => {
    if (p !== after.parts[i]) changes.push(...diffPart(p, after.parts[i]!))
  })
  return changes
}

/** The patch that undoes `patch`. */
export const invertPatch = (patch: Patch): Patch =>
  patch
    .map((c): Change => {
      switch (c.op) {
        case 'replace':
          return { ...c, from: c.to, to: c.from }
        case 'insert':
          return { ...c, op: 'delete' }
        case 'delete':
          return { ...c, op: 'insert' }
        case 'header':
          return { op: 'header', from: c.to, to: c.from }
      }
    })
    .reverse()

const idOf = (xml: string) => /^<measure id="([^"]*)"/.exec(xml)?.[1]

function applyChange(score: EditScore, c: Change): EditScore {
  if (c.op === 'header') return { ...score, header: c.to.map(parseXml) }
  const index = score.parts.findIndex((p) => p.id === c.part)
  if (index < 0) throw new Error(`A patch for a missing part ${c.part}`)
  const measures = [...score.parts[index]!.measures]
  if (c.op === 'replace') {
    const at = measures.findIndex((m) => m.id === c.id)
    if (at < 0) throw new Error(`A patch for a missing measure ${c.id}`)
    const read = readMeasureXml(c.to)
    const number = measures[at]!.attrs.number
    measures[at] =
      read.attrs.number === undefined && number !== undefined
        ? { ...read, attrs: { ...read.attrs, number } }
        : read
  } else if (c.op === 'insert') {
    if (c.at > measures.length) throw new Error(`No measure ${c.at} to insert at`)
    measures.splice(c.at, 0, ...c.measures.map(readMeasureXml))
    measures.splice(0, Infinity, ...numberedFrom(measures, c.at))
  } else {
    if (c.measures.some((xml, k) => measures[c.at + k]?.id !== idOf(xml)))
      throw new Error(`A patch deletes measures that are not there`)
    measures.splice(c.at, c.measures.length)
    measures.splice(0, Infinity, ...numberedFrom(measures, c.at))
  }
  const parts = [...score.parts]
  parts[index] = { ...parts[index]!, measures }
  return { ...score, parts }
}

/** The score with the patches applied in order. Throws when a patch does
 * not fit the score (a part or measure it changes is missing). */
export const applyPatches = (score: EditScore, patches: Patch[]): EditScore =>
  patches.flat().reduce(applyChange, score)
