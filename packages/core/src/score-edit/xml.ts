// A small XML parser and serializer, enough for MusicXML: elements,
// attributes, text and entities. Comments, processing instructions and the
// doctype are skipped; CDATA is read as text.

export interface XmlElement {
  name: string
  attrs: Record<string, string>
  children: XmlNode[]
}

export type XmlNode = XmlElement | string

const ENTITIES: Record<string, string> = {
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
}

/** Text with its entities and character references replaced. */
export function decode(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, name: string) => {
    if (name[0] === '#')
      return String.fromCodePoint(
        name[1] === 'x' || name[1] === 'X'
          ? parseInt(name.slice(2), 16)
          : Number(name.slice(1)),
      )
    return ENTITIES[name] ?? all
  })
}

const escapeText = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeAttr = (text: string) => escapeText(text).replace(/"/g, '&quot;')

/** The document's root element. Whitespace between elements is dropped;
 * an element holding only text keeps it as written. */
export function parseXml(source: string): XmlElement {
  const stack: XmlElement[] = [{ name: '#document', attrs: {}, children: [] }]
  const tag =
    /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^[>]|\[[^\]]*\])*>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/gy
  const attribute = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let at = 0
  const text = (raw: string) => {
    if (raw) stack.at(-1)!.children.push(raw)
  }
  while (at < source.length) {
    const lt = source.indexOf('<', at)
    if (lt < 0) {
      text(decode(source.slice(at)))
      break
    }
    if (lt > at) text(decode(source.slice(at, lt)))
    tag.lastIndex = lt
    const m = tag.exec(source)
    if (!m) throw new Error(`Malformed XML at ${lt}`)
    at = tag.lastIndex
    const [, cdata, close, open, attrs, selfClosing] = m
    if (cdata !== undefined) text(cdata)
    else if (close) {
      const el = stack.pop()
      if (!el || el.name !== close || stack.length === 0)
        throw new Error(`Unexpected </${close}> at ${lt}`)
      stack.at(-1)!.children.push(tidy(el))
    } else if (open) {
      const el: XmlElement = { name: open, attrs: {}, children: [] }
      for (const a of attrs!.matchAll(attribute))
        el.attrs[a[1]!] = decode(a[2] ?? a[3] ?? '')
      if (selfClosing) stack.at(-1)!.children.push(el)
      else stack.push(el)
    }
  }
  if (stack.length !== 1)
    throw new Error(`<${stack.at(-1)!.name}> is not closed`)
  const root = stack[0]!.children.find((c) => typeof c !== 'string')
  if (!root) throw new Error('No root element')
  return root
}

// joins adjacent text, and drops whitespace-only text beside elements
function tidy(el: XmlElement): XmlElement {
  const joined: XmlNode[] = []
  for (const c of el.children) {
    const last = joined.at(-1)
    if (typeof c === 'string' && typeof last === 'string')
      joined[joined.length - 1] = last + c
    else joined.push(c)
  }
  el.children = joined.some((c) => typeof c !== 'string')
    ? joined.filter((c) => typeof c !== 'string' || c.trim() !== '')
    : joined
  return el
}

function write(el: XmlElement, indent: string, out: string[]) {
  const attrs = Object.entries(el.attrs)
    .map(([k, v]) => ` ${k}="${escapeAttr(v)}"`)
    .join('')
  if (el.children.length === 0) {
    out.push(`${indent}<${el.name}${attrs}/>`)
  } else if (el.children.every((c) => typeof c === 'string')) {
    out.push(
      `${indent}<${el.name}${attrs}>${escapeText(el.children.join(''))}</${el.name}>`,
    )
  } else {
    out.push(`${indent}<${el.name}${attrs}>`)
    for (const c of el.children)
      if (typeof c === 'string') out.push(`${indent}  ${escapeText(c)}`)
      else write(c, `${indent}  `, out)
    out.push(`${indent}</${el.name}>`)
  }
}

/** The element as indented XML text. */
export function serializeXml(el: XmlElement, indent = ''): string {
  const out: string[] = []
  write(el, indent, out)
  return out.join('\n')
}

/** A new element; children given as strings are text. */
export const el = (
  name: string,
  attrs: Record<string, string> = {},
  children: XmlNode[] = [],
): XmlElement => ({ name, attrs, children })

/** The first child element with a name. */
export const child = (parent: XmlElement, name: string) =>
  parent.children.find(
    (c): c is XmlElement => typeof c !== 'string' && c.name === name,
  )

/** Every child element, or those with a name. */
export const elements = (parent: XmlElement, name?: string) =>
  parent.children.filter(
    (c): c is XmlElement =>
      typeof c !== 'string' && (name === undefined || c.name === name),
  )

/** The text inside an element (or its child of a name). */
export function textOf(parent: XmlElement | undefined, name?: string) {
  const node = parent && name ? child(parent, name) : parent
  return node?.children
    .filter((c): c is string => typeof c === 'string')
    .join('')
    .trim()
}
