import { useAdapters } from '../adapters'
import { usePreference } from './preferences'

/** Strikes pitches through the NoteSound port while the Note sounds
 * setting is on, and starts loading the piano when it is; with it off,
 * nothing sounds and the page goes on silently. */
export function useNoteSound() {
  const { noteSound } = useAdapters()
  const sounds = usePreference('noteSounds')
  if (sounds.value)
    noteSound.load().catch((error) => {
      // the page still shows everything without the piano
      console.warn('Could not load the piano', error)
    })
  return {
    sounds,
    play(pitches: number[]) {
      if (sounds.value) noteSound.play(pitches)
    },
  }
}
