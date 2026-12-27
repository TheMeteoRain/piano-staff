import { inflateSync } from 'fflate/browser'
import type { SharedPiece, SharedScores, SharedVersion } from '@piano-staff/core'

type PackedVersion = [
  id: string, level: number, bars: number, from: string,
  openingAt: number, openingLength: number, scoreAt: number, scoreLength: number,
  name: string,
  /** its fingerprint, and when it last changed in seconds since 1970 (UTC) */
  hash: string, updated: number,
]
type PackedPiece = [
  title: string, composer: string, style: string, keys: string, time: string,
  also: string[], versions: PackedVersion[],
]
interface Catalogue {
  files: { openings: string; scores: string }
  pieces: PackedPiece[]
}
type Place = [file: keyof Catalogue['files'], at: number, length: number]

/** SharedScores from the files scripts/shared-scores packs, which the
 * backend serves at `url`: the list as JSON, and two files read a slice at a time. */
export function httpSharedScores(url: string): SharedScores {
  let list: Promise<SharedPiece[]> | undefined
  let files: Catalogue['files'] | undefined
  const places = new Map<string, { opening: Place; score: Place }>()
  // files a server sent whole though a slice was asked for (a proxy that drops ranges)
  const whole = new Map<string, Promise<ArrayBuffer>>()

  async function get(name: string, init?: RequestInit) {
    const response = await fetch(`${url}/${name}`, init)
    if (!response.ok) throw new Error(`${response.status} ${name}`)
    return response
  }
  async function load(): Promise<SharedPiece[]> {
    const response = await get('catalogue.json', { cache: 'no-cache' })
    const catalogue = (await response.json()) as Catalogue
    files = catalogue.files
    return catalogue.pieces.map(([title, composer, style, keys, time, also, versions]) => ({
      id: versions[0]![0],
      title, composer, style,
      keys: keys ? keys.split(', ') : undefined,
      time: time || undefined,
      also,
      versions: versions.map(([id, level, bars, from, oAt, oLength, sAt, sLength, name, hash, updated]) => {
        places.set(id, { opening: ['openings', oAt, oLength], score: ['scores', sAt, sLength] })
        return {
          id, level, bars, from, name: name || undefined,
          hash, updated: new Date(updated * 1000).toISOString(),
        }
      }),
    }))
  }
  const pieces = () => {
    list ??= load().catch((error: unknown) => {
      list = undefined
      throw error
    })
    return list
  }
  async function slice({ id }: Pick<SharedVersion, 'id'>, part: 'opening' | 'score') {
    await pieces()
    const place = places.get(id)
    if (!place) throw new Error(`No score ${id} in Shared`)
    const [file, at, length] = place[part]
    const name = files![file]
    const all = whole.get(name)
    if (all) return (await all).slice(at, at + length)
    const response = await get(name, { headers: { Range: `bytes=${at}-${at + length - 1}` } })
    if (response.status === 206) return response.arrayBuffer()
    whole.set(name, response.arrayBuffer())
    return (await whole.get(name)!).slice(at, at + length)
  }

  return {
    pieces,
    opening: async (version) =>
      inflateSync(new Uint8Array(await slice(version, 'opening'))).slice().buffer,
    file: (version) => slice(version, 'score'),
  }
}
