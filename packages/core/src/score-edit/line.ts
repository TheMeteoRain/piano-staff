import type {
  Attributes,
  EditClef,
  EditMeasure,
  EditScore,
  Key,
  Time,
} from './model'
import { el, textOf, type XmlElement } from './xml'
import type { BarPlaces } from '../ports/notation'

/** The clefs, keys, time and staves in force where a measure starts. */
function inForce(measures: EditMeasure[], upTo: number) {
  const keys = new Map<number, Key>()
  const clefs = new Map<number, EditClef>()
  let time: Time | undefined
  let staves: number | undefined
  for (const m of measures.slice(0, upTo))
    for (const item of m.items) {
      if (item.kind !== 'attributes') continue
      for (const k of item.keys) {
        // a key for every staff replaces the per-staff ones
        if (!k.number) keys.clear()
        keys.set(k.number ?? 0, k)
      }
      for (const c of item.clefs) clefs.set(c.number ?? 1, c)
      time = item.times[0] ?? time
      staves = item.staves ?? staves
    }
  return { keys, clefs, time, staves }
}

// the part list with each part named as Verovio names a line after the
// first: by its abbreviation, or not at all
function abbreviated(partList: XmlElement): XmlElement {
  return {
    ...partList,
    children: partList.children.map((c) => {
      if (typeof c === 'string' || c.name !== 'score-part') return c
      const short = textOf(c, 'part-abbreviation')
      return {
        ...c,
        children: c.children
          .filter(
            (x) => typeof x === 'string' || x.name !== 'part-abbreviation',
          )
          .map((x) =>
            typeof x === 'string' || x.name !== 'part-name'
              ? x
              : short
                ? el('part-name', {}, [short])
                : el('part-name', { 'print-object': 'no' }, x.children),
          ),
      }
    }),
  }
}

/**
 * The score with the line and page breaks of an engraving written in (by
 * the first part's measure ids), so engraving it with its breaks kept puts
 * every measure on the line and page it was on; measures the engraving
 * doesn't know (just added) carry on the line before them. Breaks of its
 * own are replaced.
 */
export function withBreaks(score: EditScore, bars: BarPlaces): EditScore {
  const ids = score.parts[0]?.measures.map((m) => m.id) ?? []
  let last = { line: -1, page: 0 }
  const breaks = ids.map((id, i) => {
    const place = bars[id]
    if (!place) return undefined
    const kind =
      i === 0 || place.line === last.line
        ? undefined
        : place.page !== last.page
          ? 'new-page'
          : 'new-system'
    last = place
    return kind
  })
  return {
    ...score,
    parts: score.parts.map((p) => ({
      ...p,
      measures: p.measures.map((m, i) => {
        const { print: _, ...rest } = m
        const kind = breaks[i]
        return kind ? { ...rest, print: el('print', { [kind]: 'yes' }) } : rest
      }),
    })),
  }
}

/**
 * One line of a score as a document of its own, for engraving that line
 * alone at once while the whole score is engraved again in the background:
 * the measures `from`–`to` (0-based, inclusive) of every part, starting with
 * the clefs, key and (hidden) time in force there, and a system break before
 * the first measure (so Verovio's encoded breaks keep the bars on one line).
 * Other page and line breaks are left out; bar numbers stay as written.
 */
export function lineScore(
  score: EditScore,
  from: number,
  to: number,
): EditScore {
  return {
    header: score.header.map((h) =>
      h.name === 'part-list' && from > 0 ? abbreviated(h) : h,
    ),
    parts: score.parts.map((part) => {
      const context = inForce(part.measures, from)
      const measures = part.measures.slice(from, to + 1).map((m, i) => {
        const { print: _, ...rest } = m
        return i === 0
          ? { ...rest, print: el('print', { 'new-system': 'yes' }) }
          : rest
      })
      const first = measures[0]
      if (!first) return { ...part, measures }
      const own = first.items.find(
        (item): item is Attributes =>
          item.kind === 'attributes' && item.tick === 0,
      )
      const start: Attributes = {
        kind: 'attributes',
        tick: 0,
        keys: own?.keys.length ? own.keys : [...context.keys.values()],
        times: own?.times.length
          ? own.times
          : context.time
            ? [
                {
                  ...context.time,
                  attrs: { ...context.time.attrs, 'print-object': 'no' },
                },
              ]
            : [],
        staves: own?.staves ?? context.staves,
        clefs: [
          ...[...context.clefs.values()].filter(
            (c) => !own?.clefs.some((o) => (o.number ?? 1) === (c.number ?? 1)),
          ),
          ...(own?.clefs ?? []),
        ],
        other: own?.other ?? [],
      }
      measures[0] = {
        ...first,
        items: [start, ...first.items.filter((item) => item !== own)],
      }
      return { ...part, measures }
    }),
  }
}
