// Which Playwright spec files cover a set of changed files. Each rule maps a
// path pattern to the specs that exercise it; a file no rule names and that
// can reach the web app (shared UI, the app shell, engraving, config) runs
// every spec, and files the web app never loads run none.

const RULES = [
  // the photo screens' development switch loads the fake reader
  [/^packages\/platform-fake\/src\/photo-reader\.ts$/, ['import-photos', 'import-pdf', 'import-capture', 'editor-check', 'settings', 'library', 'kept-readings']],
  [/^apps\/web\/src\/app\/fake-photo-reader\.ts$/, ['import-photos', 'editor-check', 'kept-readings']],
  [/^apps\/web\/src\/app\/fake-score-exporter\.ts$/, ['export']],
  // the web app never loads these
  [/^(penpot|\.impeccable|\.claude|apps\/mobile|apps\/desktop|packages\/platform-native|packages\/platform-fake)\//, []],
  [/\.md$/, []],
  // which files Git LFS stores; LFS itself is checked by the files' own tests
  [/^\.gitattributes$/, []],
  // the coverage report (pnpm coverage:all)
  [/^(scripts\/coverage-all\.mjs|e2e\/coverage-options\.ts)$/, []],
  // the Lighthouse run against a production preview
  [/^scripts\/lighthouse\.mjs$/, []],
  // the development OpenTelemetry Collector and its compose service
  [/^(dev\/|docker-compose\.yml$)/, []],
  [/^packages\/[^/]+\/test\//, []],
  [/^apps\/web\/src\/.*\.test\.ts$/, []],

  [/^e2e\/([\w-]+)\.spec\.ts$/, (m) => [m[1]]],
  [/^e2e\/fake-midi\.ts$/, ['practice', 'exercises', 'cheat-sheets', 'editor', 'editor-play-in']],
  // the stored pieces and the setup project that imports them
  [/^e2e\/pieces(\.setup)?\.ts$/, ['practice', 'editor', 'editor-selection', 'editor-symbols', 'editor-marks', 'editor-touch']],
  [/^e2e\/fixtures\/[\w-]+\.pdf$/, ['import-pdf']],
  [/^e2e\/contrast\.ts$/, ['ui-kit']],
  [/^e2e\/wording\.ts$/, ['practice', 'import-photos', 'settings', 'library']],

  [/^apps\/web\/src\/pages\/shared\//, ['browse']],
  // the browsing lists and their music: the Library, a collection and Shared
  [/^apps\/web\/src\/(widgets\/browse|entities\/music)\//, ['browse', 'library', 'organise', 'export', 'details', 'deleting', 'backup']],
  [/^(data\/shared|scripts\/shared-scores|apps\/web\/dev-server\/shared-scores)/, ['browse']],
  [/^packages\/(core\/src\/(browse|shared|ports\/shared-scores)|platform-(web|fake)\/src\/shared-scores)\.ts$/, ['browse', 'library']],
  // the Library's piece menu and Practice's Edit open the editor; the import
  // specs start on the Library; pieces open into practice from the Library
  [/^apps\/web\/src\/pages\/library\//, ['browse', 'library', 'organise', 'export', 'editor', 'editor-check', 'import-photos', 'import-pdf', 'import-capture', 'practice', 'guides', 'kept-readings']],
  [/^apps\/web\/src\/pages\/practice\//, ['practice', 'editor']],
  // the Collections screen and its place in the navigation
  [/^apps\/web\/src\/pages\/collections\//, ['organise', 'shell']],
  // the ⋯ menus: the Library's pieces and collections, the Collections screen's rows
  [/^apps\/web\/src\/shared\/ui\/more-menu\//, ['library', 'organise', 'export', 'editor']],
  [/^apps\/web\/src\/pages\/settings\//, ['settings', 'guides']],
  [/^apps\/web\/src\/pages\/progress\//, ['progress']],
  // Exercises holds the cheat sheets' section
  [/^apps\/web\/src\/pages\/exercises\//, ['exercises', 'exercise-deck', 'cheat-sheets', 'flash-cards']],
  // the on-phone choice: the Exercises deck and Developer › Device view
  [/^apps\/web\/src\/shared\/lib\/on-phone\.ts$/, ['exercise-deck']],
  [/^apps\/web\/src\/pages\/flash-cards\//, ['flash-cards']],
  [/^apps\/web\/src\/pages\/cheat-sheet\//, ['cheat-sheets', 'notes-on-the-staff', 'flash-cards']],
  [/^apps\/web\/src\/pages\/(game|results)\//, ['exercises', 'flash-cards']],
  [/^apps\/web\/src\/pages\/dev-engine\//, ['engine']],
  [/^apps\/web\/src\/pages\/dev-ui\//, ['ui-kit', 'guides']],
  // the icon map: a name that is gone or misspelt fails the type check, so
  // a change only needs the UI kit to draw the icons
  [/^apps\/web\/src\/shared\/ui\/icon\/icons\.ts$/, ['ui-kit']],
  // the on-screen piano: drills, the sheets, falling notes, the editor's
  // input panel and the UI kit
  [/^apps\/web\/src\/shared\/ui\/piano-keyboard\//, ['exercises', 'cheat-sheets', 'notes-on-the-staff', 'practice', 'editor', 'ui-kit']],
  // the helper guides: the guide and heads-up in the Library, the tip on the UI kit
  [/^apps\/web\/src\/shared\/(lib\/guides\.ts|ui\/guide\/)/, ['guides', 'library', 'ui-kit']],
  [/^apps\/web\/src\/pages\/profile\//, ['shell']],
  [/^apps\/web\/src\/pages\/developer\//, ['shell', 'editor', 'exercise-deck']],
  [/^apps\/web\/src\/pages\/editor\//, ['editor', 'editor-selection', 'editor-symbols', 'editor-check', 'editor-marks', 'editor-play-in', 'editor-touch', 'guides']],
  [/^apps\/web\/src\/widgets\/score-sheet\//, ['practice', 'editor', 'editor-selection', 'editor-symbols', 'editor-check', 'editor-marks', 'editor-play-in', 'editor-touch']],
  [/^apps\/web\/src\/shared\/lib\/(paper|midi-keyboard)\.ts$/, ['practice', 'editor']],
  // practice, export and thumbnails load a piece as saved (its file and its
  // saved patches), practice and export without its empty measures at the end
  [/^apps\/web\/src\/shared\/lib\/played-file\.ts$/, ['practice', 'export', 'library', 'editor', 'editor-check']],
  [/^apps\/web\/src\/shared\/ui\/bottom-sheet\//, ['library', 'export', 'practice', 'exercises', 'ui-kit', 'import-photos', 'import-pdf', 'import-capture']],
  [/^apps\/web\/src\/shared\/ui\/dialog\//, ['library', 'export', 'editor', 'settings', 'shell', 'ui-kit', 'import-photos', 'import-pdf', 'import-capture']],
  [/^apps\/web\/src\/features\/import-score\/model\/(capture[\w-]*|telemetry)\.ts$/, ['import-capture']],
  // the developer's sample scores to import (developer tools only)
  [/^apps\/web\/(dev-scores\/|src\/features\/import-score\/(model\/sample-scores[\w-]*\.ts|ui\/SampleScores\.vue)$)/, ['import-photos']],
  [/^apps\/web\/src\/features\/import-score\//, ['library', 'import-photos', 'import-pdf', 'import-capture', 'editor-check', 'guides', 'kept-readings']],
  [/^apps\/web\/dev-server\//, []],
  // Settings › About › Open-source licences: the list the build makes, its
  // parts that are not packages and their licence texts
  [/^apps\/web\/build\/.*\.test\.ts$/, []],
  [/^scripts\/licences\.test\.ts$/, []],
  // Verovio's WebAssembly, loaded by every engraving
  [/^apps\/web\/build\/verovio-wasm\.ts$/, ['practice', 'exercises', 'library', 'editor', 'engine', 'settings']],
  [/^(apps\/web\/(build|licences)\/|scripts\/licences\.ts$)/, ['settings']],
  [/^apps\/web\/public\/(reader\/(shared\/)?LICENSE[\w.-]*|piano\/[\w-]+\/PUBLIC-DOMAIN)\.txt$/, ['settings']],
  [/^apps\/web\/src\/features\/export-pieces\//, ['export', 'editor']],
  // moving a piece between stages: the Library's piece menu, switch and
  // choosing bar, Practice's stage button, More and end card
  [/^apps\/web\/src\/features\/move-stage\//, ['organise', 'library', 'practice']],
  // collections: the Collections screen and the starred ones in the
  // sidebar, the New collection dialog (in the app shell), the collection
  // pages and checklists
  [/^apps\/web\/src\/features\/collections\//, ['organise', 'shell']],
  // the menus and sheets of choices: stages and collections
  [/^apps\/web\/src\/shared\/ui\/choice\//, ['organise', 'practice']],
  [/^apps\/web\/src\/entities\/piece\//, ['library', 'export', 'editor']],
  [/^apps\/web\/src\/entities\/drill\//, ['exercises', 'cheat-sheets', 'notes-on-the-staff', 'flash-cards']],
  [/^apps\/web\/src\/widgets\/game-bar\//, ['exercises', 'flash-cards']],
  // the topic and mode switcher: flash cards, the game bar, the sheets' titles
  [/^apps\/web\/src\/widgets\/topic-switcher\//, ['flash-cards', 'exercises', 'cheat-sheets', 'notes-on-the-staff']],
  [/^apps\/web\/src\/widgets\/app-nav\//, ['shell', 'organise']],

  [/^packages\/core\/src\/(practice|wait-mode|falling)\.ts$/, ['practice']],
  [/^packages\/core\/src\/practice-record\.ts$/, ['practice', 'progress']],
  [/^packages\/core\/src\/score\.ts$/, ['practice', 'library']],
  // the key signatures sheet engraves with drill-staff and spells with drills
  [/^packages\/core\/src\/(drill-staff|drills)\.ts$/, ['exercises', 'progress', 'cheat-sheets', 'notes-on-the-staff', 'flash-cards']],
  // the notes sheet's staves and the learner's landmarks (also on flash cards)
  [/^packages\/core\/src\/staff-notes\.ts$/, ['notes-on-the-staff', 'flash-cards']],
  [/^packages\/core\/src\/drill-[\w-]+\.ts$/, ['exercises', 'progress', 'flash-cards']],
  [/^packages\/core\/src\/(flash-cards|exercise-modes)\.ts$/, ['flash-cards', 'exercises', 'cheat-sheets', 'notes-on-the-staff']],
  [/^packages\/core\/src\/cheat-sheets\.ts$/, ['exercises', 'cheat-sheets', 'notes-on-the-staff']],
  [/^packages\/core\/src\/chords-scales\.ts$/, ['cheat-sheets']],
  [/^packages\/core\/src\/(library|import-score)\.ts$/, ['library', 'organise']],
  [/^packages\/core\/src\/(piece|ports\/score-store)\.ts$/, ['library', 'organise', 'editor', 'editor-check']],
  // what Maestro read, kept with a piece for the editor's To check
  [/^packages\/core\/src\/transcription\.ts$/, ['import-photos', 'editor-check']],
  [/^packages\/core\/src\/progress\.ts$/, ['progress']],
  [/^packages\/(core\/src\/(collection|ports\/collection-store)|platform-web\/src\/collection-store)\.ts$/, ['organise']],
  [/^packages\/core\/src\/(export|ports\/score-exporter)\.ts$/, ['export']],
  [/^packages\/platform-web\/src\/score-exporter\.ts$/, ['export']],
  [/^packages\/core\/src\/score-edit\/(new-score|patch|musicxml-read|musicxml-write|xml)\.ts$/, ['editor', 'editor-selection', 'editor-symbols', 'editor-marks', 'practice', 'export']],
  // Play it in: what was played, written into the score
  [/^packages\/core\/src\/score-edit\/play-in\.ts$/, ['editor-play-in']],
  [/^packages\/core\/src\/score-edit\//, ['editor', 'editor-selection', 'editor-symbols', 'editor-check', 'editor-marks', 'editor-play-in', 'editor-touch']],
  // the editor's preview of a symbol
  [/^packages\/engine\/src\/mark-added\.ts$/, ['editor-symbols']],
  [/^packages\/core\/src\/photo-import\.ts$/, ['import-photos', 'import-pdf', 'import-capture', 'editor-check', 'kept-readings']],
  // a reading of photos kept on the device, picked up after a reload
  [/^packages\/(core\/src\/ports|platform-web\/src)\/reading-store\.ts$/, ['kept-readings']],
  [/^packages\/core\/src\/ports\/pdf-renderer\.ts$/, ['import-pdf']],
  // the piece's details read while importing (MusicXML, a PDF's text, the reader)
  [/^packages\/core\/src\/(piece-details|ports\/photo-reader)\.ts$/, ['library', 'import-photos', 'import-pdf', 'kept-readings']],
  [/^packages\/core\/src\/(preferences|settings-search)\.ts$/, ['settings', 'guides', 'notes-on-the-staff']],
  [/^packages\/core\/src\/guides\.ts$/, ['guides']],
  [/^packages\/engine\/src\/(player|playback|samples|sheet)\.ts$/, ['practice', 'engine', 'editor-play-in']],
  [/^packages\/engine\/src\/midi\.ts$/, ['practice', 'exercises']],
  [/^packages\/platform-web\/src\/practice-records\.ts$/, ['practice', 'progress']],
  [/^packages\/platform-web\/src\/drill-results\.ts$/, ['exercises', 'progress']],
  [/^packages\/platform-web\/src\/score-store\.ts$/, ['library', 'editor', 'editor-check']],
  // the database's upgrades (a new store, a migration) open with every record
  [/^packages\/platform-web\/src\/database\.ts$/, ['library', 'organise', 'editor', 'practice', 'progress', 'exercises', 'kept-readings']],
  [/^packages\/platform-web\/src\/preferences\.ts$/, ['settings']],
  [/^packages\/platform-web\/src\/midi-input\.ts$/, ['practice', 'exercises']],
  [/^packages\/platform-web\/src\/url\.d\.ts$/, ['import-pdf']],
  [/^packages\/platform-web\/src\/pdf-renderer\.ts$/, ['import-pdf']],
]

/** The spec names ("practice") the changed files need, or 'all'. */
export function specsFor(files) {
  const specs = new Set()
  for (const file of files) {
    const rule = RULES.find(([pattern]) => pattern.test(file))
    if (!rule) return 'all'
    const [pattern, to] = rule
    for (const spec of typeof to === 'function' ? to(file.match(pattern)) : to)
      specs.add(spec)
  }
  return [...specs].sort()
}
