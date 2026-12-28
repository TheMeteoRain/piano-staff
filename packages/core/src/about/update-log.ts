// What Settings › About › Update log shows, newest first. Written by hand for
// learners, not taken from commits: add each version before its release, with
// what they will notice.
export const UPDATE_LOG: { version: string; changes: string[] }[] = [
  {
    version: '1.0.0-beta5',
    changes: [
      'Importing a PDF works on the web again.',
      'A score file can no longer run scripts hidden in it.',
      'Drills and the circle of fifths fit a phone held sideways.',
      'Maestro keeps the C and ¢ time signatures as printed.',
      'Import says how many photos or pages fit in one go, and what to do when there are too many.',
      'With page breaks or two pages, and in print, full pages no longer run over the edge of the paper.',
      'Scores for four or more players are drawn with a bracket, and bar lines that stop at each staff.',
    ],
  },
  {
    version: '1.0.0-beta4',
    changes: ['Signing in with Google works on the web again.'],
  },
  {
    version: '1.0.0-beta2',
    changes: [
      'Every score shows its level, from Beginner to Expert, and you can filter by it.',
      'With an account, a change on one device shows on your others in about a second.',
      'First steps on your profile show what the app can do, and tick themselves off as you go.',
      'The empty Library shows every way to bring in a score and what else is in the app. Import finds MusicXML, photos and PDFs with one button.',
      'Exercises are grouped by subject, with a clearer layout on phones.',
      'Change an exercise’s settings from the round itself, with the cog.',
      'Notes on the staff has more to choose: which notes and names show, the range, and a printed sheet.',
      'The metronome can click on every measure, every 2 beats, every beat or every half beat.',
      'Remove a loop with the cross beside its label on the sheet.',
      'A loop can start with an empty measure each time around, so you can get ready.',
      'An open score has Edit, Move to and Add to collection in its ⋯ menu, and always opens in the Page layout.',
      'The Library starts with all your scores. Messages show at the top left, and you can dismiss them.',
      'Everyone can create an account and sign in.',
      'MIDI keyboards are off until you turn them on in Settings.',
      'Photos you import are kept in Safari’s private windows too.',
    ],
  },
  {
    version: '1.0.0-beta1',
    changes: [
      'Musical Sight is rebuilt from the ground up. This is its first beta.',
      'Practise a score as sheet music or as falling notes. Hear it played, slow it down and loop the measures that are hard.',
      'Import MusicXML files, PDFs, photos and screenshots, and correct any note yourself.',
      'Shared has free scores to preview and add to your library.',
      'Exercises train reading notes, key signatures and chords.',
      'Sort your scores into collections, save a backup, and export to PDF, MusicXML or MIDI.',
      'An account keeps your music the same on all your devices, and lets you import photos, screenshots and PDFs.',
      'There are apps for Windows, Mac and Linux, which update themselves.',
    ],
  },
]
