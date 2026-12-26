import type { EditPart, EditScore } from './model'
import type { XmlElement } from './xml'

const isSlur = (x: XmlElement) => x.name === 'slur'

/** The slur ends in a part, and which of them have no other end. */
function slurEnds(part: EditPart) {
  const all = new Set<XmlElement>()
  const lone = new Set<XmlElement>()
  const open = new Map<string, XmlElement>()
  for (const m of part.measures) {
    const here: { x: XmlElement; tick: number }[] = []
    for (const v of m.voices) {
      let tick = 0
      for (const e of v.events) {
        for (const n of e.notes)
          for (const x of n.notations) if (isSlur(x)) here.push({ x, tick })
        tick += e.ticks
      }
    }
    // in the order they sound; one that ends where another starts, first
    const stops = (x: XmlElement) => (x.attrs.type === 'stop' ? 0 : 1)
    here.sort((a, b) => a.tick - b.tick || stops(a.x) - stops(b.x))
    for (const { x } of here) {
      all.add(x)
      const number = x.attrs.number ?? '1'
      if (x.attrs.type === 'start') {
        const before = open.get(number)
        if (before) lone.add(before)
        open.set(number, x)
      } else if (x.attrs.type === 'stop' && !open.delete(number)) lone.add(x)
    }
  }
  for (const x of open.values()) lone.add(x)
  return { all, lone }
}

/** `after` without the slur ends whose other end the edit took away: an
 * engraver joins such an end to some other note. Ends that were alone before
 * the edit stay as the file has them. */
export function withoutHalfSlurs(before: EditScore, after: EditScore): EditScore {
  let changed = false
  const parts = after.parts.map((part, i) => {
    const old = before.parts[i]
    if (!old || part === old) return part
    const was = slurEnds(old)
    const now = slurEnds(part)
    if ([...was.all].every((x) => now.all.has(x))) return part
    const cut = new Set([...now.lone].filter((x) => was.all.has(x) && !was.lone.has(x)))
    if (!cut.size) return part
    changed = true
    return {
      ...part,
      measures: part.measures.map((m) => {
        const here = m.voices.some((v) =>
          v.events.some((e) => e.notes.some((n) => n.notations.some((x) => cut.has(x)))),
        )
        if (!here) return m
        return {
          ...m,
          voices: m.voices.map((v) => ({
            ...v,
            events: v.events.map((e) => ({
              ...e,
              notes: e.notes.map((n) => ({
                ...n,
                notations: n.notations.filter((x) => !cut.has(x)),
              })),
            })),
          })),
        }
      }),
    }
  })
  return changed ? { ...after, parts } : after
}
