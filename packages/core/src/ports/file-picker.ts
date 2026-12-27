import type { ChosenFile } from '../import-score'

/** The system's file picker, for choosing a score to import. */
export interface FilePicker {
  /** Opens the picker; resolves to the chosen file, or undefined if the
   * learner cancelled. */
  pick(): Promise<ChosenFile | undefined>
  /** The same for any number of files; none if the learner cancelled. */
  pickSeveral(): Promise<ChosenFile[]>
}
