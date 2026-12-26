// Values across a WebView's bridge, which carries only strings: JSON, with
// what JSON can't hold (bytes, blobs, undefined in a list) under a tag.

type Tagged = { $bytes: string } | { $blob: string; type: string } | { $none: 1 }

/** Bytes as base64. */
export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

export const fromBase64 = (text: string): ArrayBuffer =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer

/** `value` as text. */
export async function pack(value: unknown): Promise<string> {
  const tagged = async (v: unknown): Promise<unknown> => {
    if (v === undefined) return { $none: 1 } satisfies Tagged
    if (v === null || typeof v !== 'object') return v
    if (v instanceof ArrayBuffer) return { $bytes: toBase64(v) } satisfies Tagged
    if (v instanceof Blob)
      return { $blob: toBase64(await v.arrayBuffer()), type: v.type } satisfies Tagged
    if (Array.isArray(v)) return Promise.all(v.map(tagged))
    return Object.fromEntries(
      await Promise.all(
        Object.entries(v)
          .filter(([, x]) => x !== undefined)
          .map(async ([key, x]) => [key, await tagged(x)] as const),
      ),
    )
  }
  return JSON.stringify(await tagged(value))
}

export function unpack(text: string): unknown {
  const plain = (v: unknown): unknown => {
    if (v === null || typeof v !== 'object') return v
    if (Array.isArray(v)) return v.map(plain)
    if ('$none' in v) return undefined
    if ('$bytes' in v) return fromBase64(v.$bytes as string)
    if ('$blob' in v)
      return new Blob([fromBase64(v.$blob as string)], {
        type: 'type' in v ? String(v.type) : '',
      })
    return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, plain(x)]))
  }
  return plain(JSON.parse(text))
}
