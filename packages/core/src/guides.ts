import type { Preferences } from './ports/preferences'

/** The helper guides (DESIGN.md, Helper guides): the first-use guide for
 * New piece with an empty Library, the heads-up about photos and PDFs after
 * the first MusicXML import, the editor's tip about Write notes, and Practice's heads-up about
 * calibrating the sound. */
export type GuideId =
  | 'new-piece-empty-library'
  | 'photos-and-pdfs'
  | 'write-notes'
  | 'calibrate-sound'

const seen = (preferences: Preferences) =>
  new Set(preferences.get('seenGuides').split(',').filter(Boolean))

/** Whether a guide may show now: guides are on, this one was never
 * dismissed, no other is showing, and the learner isn't playing or in a
 * drill round. */
export function mayShowGuide(
  preferences: Preferences,
  id: GuideId,
  now: { showing?: GuideId; busy?: boolean } = {},
): boolean {
  return (
    preferences.get('tipsAndGuides') &&
    !now.showing &&
    !now.busy &&
    !seen(preferences).has(id)
  )
}

/** Remembers that a guide was dismissed, so it never shows again. */
export function dismissGuide(preferences: Preferences, id: GuideId) {
  preferences.set('seenGuides', [...seen(preferences).add(id)].join(','))
}

/** Every guide may show once more. No page offers this alone; Reset settings
 * does it too. */
export function resetGuides(preferences: Preferences) {
  preferences.set('seenGuides', '')
}
