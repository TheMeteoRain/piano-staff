import type { ChosenFile, FilePicker } from '@piano-staff/core'

export interface FakeFilePicker extends FilePicker {
  /** The file the next pick() returns; undefined acts as a cancel. */
  next: ChosenFile | undefined
}

/** FilePicker that hands out whatever the test put in `next`. */
export function fakeFilePicker(): FakeFilePicker {
  const picker: FakeFilePicker = {
    next: undefined,
    async pick() {
      const file = picker.next
      picker.next = undefined
      return file
    },
    async pickSeveral() {
      const file = await picker.pick()
      return file ? [file] : []
    },
  }
  return picker
}
