import { LAYERS } from 'smplr'

/** File name of a Splendid Grand Piano sample: smplr's name with "#" as "s". */
export const sampleFile = (name: string) => `${name.replaceAll('#', 's')}.ogg`

/** The sample files one velocity layer plays (layers share some files). */
export function layerFiles(layer: 'PPP' | 'PP' | 'MP' | 'MF' | 'FF'): string[] {
  const found = LAYERS.find((l) => l.name === layer)
  if (!found) throw new Error(`Unknown piano layer ${layer}`)
  return [...new Set(found.samples.map(([, name]) => sampleFile(String(name))))]
}

/** Every sample file of the five layers, each once. */
export const allFiles = () => [
  ...new Set(
    LAYERS.flatMap((l) => l.samples.map(([, n]) => sampleFile(String(n)))),
  ),
]
