/** An image as stored: Safari's private windows can't put a Blob in
 * IndexedDB, but they can its bytes. */
interface StoredImage {
  imageBytes: ArrayBuffer
  type: string
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  Object.prototype.toString.call(v) === '[object Object]'
const isStoredImage = (v: Record<string, unknown>): v is Record<string, unknown> & StoredImage =>
  'imageBytes' in v

/** The value to put in IndexedDB: a copy with its images as bytes. What it
 * holds twice stays one object. Await it before the transaction starts, as
 * a transaction doesn't wait for reading images. */
export async function toStored<T>(value: T): Promise<T> {
  const seen = new Map<unknown, Promise<unknown>>()
  const copy = (v: unknown): Promise<unknown> => {
    let made = seen.get(v)
    if (!made) seen.set(v, (made = make(v)))
    return made
  }
  const make = async (v: unknown): Promise<unknown> => {
    if (v instanceof Blob) return { imageBytes: await v.arrayBuffer(), type: v.type }
    if (Array.isArray(v)) return Promise.all(v.map(copy))
    if (!isObject(v)) return v
    return Object.fromEntries(
      await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await copy(x)] as const)),
    )
  }
  return (await copy(value)) as T
}

/** The value as it was before toStored. An image stored as a Blob, as
 * version 1.0.0-beta1 did, stays one. */
export function fromStored<T>(value: T): T {
  const seen = new Map<unknown, unknown>()
  const copy = (v: unknown): unknown => {
    if (!Array.isArray(v) && !isObject(v)) return v
    let made = seen.get(v)
    if (!made) {
      if (Array.isArray(v)) made = v.map(copy)
      else if (isStoredImage(v)) made = new Blob([v.imageBytes], { type: v.type })
      else made = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)]))
      seen.set(v, made)
    }
    return made
  }
  return copy(value) as T
}
