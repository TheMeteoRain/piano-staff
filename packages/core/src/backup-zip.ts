// The .zip a backup is kept in. Written as a stream, and read one file at a
// time from the archive's directory, so a large library is never in memory
// twice. What is read is untrusted: sizes and places are checked before
// anything is unpacked, and names only look files up, never say where to
// write.
import {
  inflateSync,
  strFromU8,
  Zip,
  ZipDeflate,
  ZipPassThrough,
} from 'fflate/browser'

/** The most a file in a backup, its records, and all of it unpacked may
 * take. The same limits hold when a backup is made, so one the app made can
 * always be restored. */
export const LARGEST_FILE = 64_000_000
export const LARGEST_RECORDS = 256_000_000
export const LARGEST_BACKUP = 2_000_000_000

/** Not a zip, or a zip that isn't whole. */
export class BadZip extends Error {
  override name = 'BadZip'
  constructor(readonly kind: 'not-zip' | 'damaged' | 'too-large') {
    super(`Zip: ${kind}`)
  }
}

/** A zip being written: `parts` is the archive, in order. */
export function zipWriter() {
  const parts: Uint8Array[] = []
  const zip = new Zip((error, part) => {
    if (error) throw error
    if (part.length) parts.push(part)
  })
  let size = 0
  return {
    /** Adds a file from its pieces; `packed` data isn't compressed again. */
    add(name: string, pieces: Uint8Array[], packed = false) {
      for (const piece of pieces) size += piece.length
      if (size > LARGEST_BACKUP) throw new BadZip('too-large')
      const file = packed ? new ZipPassThrough(name) : new ZipDeflate(name)
      zip.add(file)
      for (const piece of pieces) file.push(piece)
      file.push(new Uint8Array(0), true)
    },
    end() {
      zip.end()
      return parts
    },
  }
}

interface Entry {
  method: number
  crc: number
  packed: number
  size: number
  at: number
}

const crcOf = (data: Uint8Array) => {
  const file = new ZipPassThrough('')
  file.ondata = () => undefined
  file.push(data, true)
  return file.crc >>> 0
}

const DIRECTORY_END = 0x06054b50
const DIRECTORY_ENTRY = 0x02014b50
const LOCAL_ENTRY = 0x04034b50

/** Opens a zip: `read` unpacks one of its files, checked against its size
 * and checksum, or gives undefined for a name it doesn't hold. */
export function openZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (at: number) => view.getUint16(at, true)
  const u32 = (at: number) => view.getUint32(at, true)
  if (bytes.length < 4 || (u32(0) !== LOCAL_ENTRY && u32(0) !== DIRECTORY_END))
    throw new BadZip('not-zip')

  // the directory's end is the last thing in the file, before a comment of
  // up to 65,535 bytes
  let end = bytes.length - 22
  const first = Math.max(0, end - 0xffff)
  while (end >= first && u32(end) !== DIRECTORY_END) end--
  if (end < first) throw new BadZip('damaged')

  const entries = new Map<string, Entry>()
  let total = 0
  let at = u32(end + 16)
  for (let n = u16(end + 10); n > 0; n--) {
    if (at + 46 > end || u32(at) !== DIRECTORY_ENTRY) throw new BadZip('damaged')
    const nameEnd = at + 46 + u16(at + 28)
    if (nameEnd > end) throw new BadZip('damaged')
    const name = strFromU8(bytes.subarray(at + 46, nameEnd), true)
    if (entries.has(name)) throw new BadZip('damaged')
    const entry: Entry = {
      method: u16(at + 10),
      crc: u32(at + 16),
      packed: u32(at + 20),
      size: u32(at + 24),
      at: u32(at + 42),
    }
    total += entry.size
    if (total > LARGEST_BACKUP) throw new BadZip('too-large')
    entries.set(name, entry)
    at = nameEnd + u16(at + 30) + u16(at + 32)
  }

  return {
    read(name: string, largest: number): Uint8Array | undefined {
      const entry = entries.get(name)
      if (!entry) return undefined
      if (entry.size > largest) throw new BadZip('too-large')
      const { at, method, packed, size } = entry
      if (at + 30 > end || u32(at) !== LOCAL_ENTRY) throw new BadZip('damaged')
      const start = at + 30 + u16(at + 26) + u16(at + 28)
      if (start + packed > end) throw new BadZip('damaged')
      const stored = bytes.subarray(start, start + packed)
      let data: Uint8Array
      if (method === 0) data = stored
      else if (method === 8)
        try {
          // unpacks into `size` bytes and no more, whatever the data holds
          data = inflateSync(stored, { out: new Uint8Array(size) })
        } catch {
          throw new BadZip('damaged')
        }
      else throw new BadZip('damaged')
      if (data.length !== size || crcOf(data) !== entry.crc)
        throw new BadZip('damaged')
      return data
    },
  }
}
