import { fold, searchWords } from '@piano-staff/core'

/** Whether a text has every word of the search at the start of one of its
 * own, as a menu's search looks for its choices. */
export function wordsIn(search: string) {
  const words = searchWords(search)
  return (text: string) => {
    const folded = ` ${fold(text).replace(/[^a-z0-9]+/g, ' ')}`
    return words.every((w) => folded.includes(` ${w}`))
  }
}
