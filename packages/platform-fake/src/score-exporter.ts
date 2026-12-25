import {
  extension,
  type ExportFile,
  type ExportFormat,
  type SavedFile,
  type ScoreExporter,
} from '@piano-staff/core'

export interface FakeScoreExporter extends ScoreExporter {
  /** every file saved, in order */
  saved: SavedFile[]
}

/** ScoreExporter that makes a small file per format (two pages of page
 * images), fails the formats in `fail`, and keeps what is saved. */
export function fakeScoreExporter(
  fail: ExportFormat[] = [],
): FakeScoreExporter {
  const saved: SavedFile[] = []
  const file = (name: string, text = name): ExportFile => ({
    name,
    data: new TextEncoder().encode(text),
    type: 'application/octet-stream',
  })
  return {
    saved,
    async export(_file, format, { name, image }) {
      if (fail.includes(format)) throw new Error(`${format} fails`)
      const ext = extension(format, image)
      return format === 'images'
        ? [file(`${name} page 1.${ext}`), file(`${name} page 2.${ext}`)]
        : [file(`${name}.${ext}`)]
    },
    // the .zip holds its file names, one a line
    zip: async (name, files) =>
      file(name, files.map((f) => f.name).join('\n')),
    async save(f) {
      saved.push(f)
    },
    // the share panel takes anything and keeps it with the saved files
    canShare: () => true,
    async share(f) {
      saved.push(f)
    },
  }
}
