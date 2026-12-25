import type {
  ExportFile,
  ExportFormat,
  PageImageType,
  SavedFile,
} from '../export'

/** Where the learner chose to save a file. */
export interface SavePlace {
  /** the file's name there */
  name: string
  /** Writes the file there. Rejects when it couldn't be written; a file it
   * would have replaced is then still whole. */
  save(file: SavedFile): Promise<void>
}

/** Makes a piece's files in the export formats, packs several into one
 * .zip, and hands a finished file to the platform to save or to the
 * system share panel. */
export interface ScoreExporter {
  /** The files of one score in one format, named `${name}.ext`: one file,
   * or one per page for page images (`${name} page 2.png`). Rejects when the
   * format can't be made from this score. */
  export(
    file: ArrayBuffer,
    format: ExportFormat,
    options: { name: string; image: PageImageType },
  ): Promise<ExportFile[]>
  /** One .zip holding the files at their names (paths inside it). */
  zip(name: string, files: ExportFile[]): Promise<ExportFile>
  /** Saves the file where the platform keeps downloads. Rejects when it
   * couldn't be written (a browser's own download can't tell). `app-folder`
   * when the only place was the app's own folder, which goes with the app. */
  save(file: SavedFile): Promise<undefined | 'app-folder'>
  /** Asks the learner where to save a file, offering `name`; call it while a
   * press is being handled. Undefined when they cancel. Missing where the
   * platform can't ask, and `save` is what there is. */
  choosePlace?(name: string): Promise<SavePlace | undefined>
  /** Whether the system share panel takes a file with this name (its type
   * follows the extension). */
  canShare(name: string): boolean
  /** Opens the system share panel with the file. Rejects with an
   * `AbortError` when the learner closes it, and with another error when
   * the system won't share it. */
  share(file: SavedFile): Promise<void>
}
