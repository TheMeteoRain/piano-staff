// What an edit adds to an engraved line, told apart from what was there,
// so the editor can preview a symbol on the score before it is added.

// the engraved things an edit adds, by their class in Verovio's SVG
const MARKS = new Set([
  'note',
  'rest',
  'artic',
  'verse',
  'dynam',
  'hairpin',
  'dir',
  'tempo',
  'harm',
  'slur',
  'tie',
  'fing',
  'fermata',
  'trill',
  'mordent',
  'turn',
  'arpeg',
  'pedal',
  'octave',
  'clef',
  'keySig',
  'meterSig',
  'tuplet',
  'barLine',
  'ending',
])

/** Each mark of an engraved line with what identifies it (its measure,
 * class, glyphs and words, and a note's own id) and where its tag
 * starts. */
function marksOf(svg: string) {
  const tokens = /<g\b([^>]*?)(\/?)>|<\/g>|<use\b[^>]*?href="#([^"-]+)[^"]*"[^>]*>|>([^<>]*\S[^<>]*)</g
  const open: { cls: string; id?: string; mark: number }[] = []
  const marks: { at: number; key: string[] }[] = []
  let measure = ''
  for (let m = tokens.exec(svg); m; m = tokens.exec(svg)) {
    if (m[0] === '</g>') {
      const closed = open.pop()
      if (closed?.cls === 'measure') measure = ''
      continue
    }
    const owner = [...open].reverse().find((g) => g.mark >= 0)
    if (m[3] !== undefined || m[4] !== undefined) {
      if (owner) marks[owner.mark]!.key.push(m[3] ?? m[4]!.trim())
      continue
    }
    const attrs = m[1]!
    const cls = attrs.match(/\bclass="([^" ]+)/)?.[1] ?? ''
    const id = attrs.match(/\bid="([^"]+)"/)?.[1]
    if (cls === 'measure') measure = id ?? ''
    let mark = -1
    if (MARKS.has(cls)) {
      mark = marks.length
      const own = cls === 'note' || cls === 'rest' ? (id ?? '') : ''
      marks.push({ at: m.index, key: [measure, cls, own] })
    }
    if (!m[2]) open.push({ cls, id, mark })
  }
  return marks.map((x) => ({ at: x.at, key: x.key.join('|') }))
}

/**
 * The line `after` with the marks `before` doesn't have taken into a class
 * (the editor's preview of a symbol): marks are told apart by their
 * measure, class, glyphs, words and, for notes, their own ids, so the same
 * line engraved again with one mark added has just that one marked.
 */
export function markAdded(before: string, after: string, className: string): string {
  const left = new Map<string, number>()
  for (const { key } of marksOf(before)) left.set(key, (left.get(key) ?? 0) + 1)
  const added: number[] = []
  for (const { at, key } of marksOf(after)) {
    const n = left.get(key) ?? 0
    if (n > 0) left.set(key, n - 1)
    else added.push(at)
  }
  let out = after
  for (const at of added.reverse()) {
    const tag = out.slice(at, out.indexOf('>', at))
    out =
      out.slice(0, at) +
      tag.replace(/\bclass="([^"]*)"/, `class="$1 ${className}"`) +
      out.slice(at + tag.length)
  }
  return out
}
