import { inflateRawSync } from 'node:zlib'

/** The MusicXML text inside an .mxl (a zip): the file META-INF/container.xml
 * names, or the first .musicxml/.xml outside META-INF. Test code only. */
export function mxlText(file: ArrayBuffer): string {
  const bytes = new Uint8Array(file)
  const view = new DataView(file)
  const entries = new Map<string, Uint8Array>()
  // the central directory lists every file with its sizes
  let end = bytes.length - 22
  while (view.getUint32(end, true) !== 0x06054b50) end--
  let at = view.getUint32(end + 16, true)
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(at + 10, true)
    const size = view.getUint32(at + 20, true)
    const nameLength = view.getUint16(at + 28, true)
    const skip = view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    const local = view.getUint32(at + 42, true)
    const name = new TextDecoder().decode(
      bytes.subarray(at + 46, at + 46 + nameLength),
    )
    const data =
      local +
      30 +
      view.getUint16(local + 26, true) +
      view.getUint16(local + 28, true)
    const raw = bytes.subarray(data, data + size)
    entries.set(name, method === 8 ? inflateRawSync(raw) : raw)
    at += 46 + nameLength + skip
  }
  const decode = (b: Uint8Array) => new TextDecoder().decode(b)
  const container = entries.get('META-INF/container.xml')
  const root = container && decode(container).match(/full-path="([^"]+)"/)?.[1]
  const name =
    root ??
    [...entries.keys()].find(
      (k) => !k.startsWith('META-INF') && /\.(musicxml|xml)$/.test(k),
    )
  if (!name || !entries.has(name)) throw new Error('No MusicXML in the archive')
  return decode(entries.get(name)!)
}
