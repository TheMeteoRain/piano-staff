// The editor's save line and the time a draft was made (DESIGN.md, Score
// editor › Saving).
import type { SaveState } from './editor-session'

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const pad = (n: number) => String(n).padStart(2, '0')
const clock = (at: Date) => `${pad(at.getHours())}:${pad(at.getMinutes())}`
const day = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** "Editing · no changes yet", "… · unsaved changes", "… · saved at 14:32"
 * (after a save in this visit, until the next edit); `lead` is "Editing"
 * or "Transcribed by Maestro 3". A failed save reads "Couldn’t save · try
 * again" on its own, one of a score changed elsewhere "Changed elsewhere ·
 * not saved". */
export function saveLine(lead: string, state: SaveState, savedAt?: Date) {
  if (state === 'failed') return 'Couldn’t save · try again'
  if (state === 'changed') return 'Changed elsewhere · not saved'
  const where = {
    saved: savedAt ? `saved at ${clock(savedAt)}` : 'no changes yet',
    unsaved: 'unsaved changes',
    saving: 'saving…',
  }[state]
  return `${lead} · ${where}`
}

/** When a draft was made, in the device's time zone: "today at 14:32",
 * "yesterday at 09:05", "12 Oct at 18:40". */
export function draftTime(at: Date, now = new Date()) {
  const days = Math.round((day(now) - day(at)) / 86_400_000)
  const date =
    days <= 0
      ? 'today'
      : days === 1
        ? 'yesterday'
        : `${at.getDate()} ${MONTHS[at.getMonth()]}`
  return `${date} at ${clock(at)}`
}
