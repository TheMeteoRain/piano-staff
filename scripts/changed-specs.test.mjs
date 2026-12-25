import { expect, it } from 'vitest'
import { specsFor } from './changed-specs.mjs'

it('picks the specs that cover the changed files', () => {
  expect(
    specsFor([
      'apps/web/src/pages/practice/ui/FollowChip.vue',
      'packages/core/src/progress.ts',
      'e2e/library.spec.ts',
    ]),
  ).toEqual(['editor', 'library', 'practice', 'progress'])
  expect(specsFor(['DESIGN.md', 'apps/mobile/src/x.vue'])).toEqual([])
  expect(specsFor(['apps/web/src/features/import-score/model/capture.ts'])).toEqual(['import-capture'])
  expect(
    specsFor(['apps/web/dev-scores/README.md', 'apps/web/src/features/import-score/ui/SampleScores.vue']),
  ).toEqual(['import-photos'])
  expect(
    specsFor([
      'apps/web/src/pages/editor/ui/EditorPage.vue',
      'apps/web/src/widgets/score-sheet/ui/ScoreSheet.vue',
      'packages/core/src/score-edit/ops.ts',
    ]),
  ).toEqual(['editor', 'editor-check', 'editor-marks', 'editor-play-in', 'editor-selection', 'editor-symbols', 'editor-touch', 'guides', 'practice'])
  expect(
    specsFor([
      'apps/web/src/pages/cheat-sheet/ui/KeyCard.vue',
      'packages/core/src/cheat-sheets.ts',
    ]),
  ).toEqual(['cheat-sheets', 'exercises', 'flash-cards', 'notes-on-the-staff'])
  expect(specsFor(['packages/core/src/staff-notes.ts'])).toEqual(['flash-cards', 'notes-on-the-staff'])
  expect(specsFor(['packages/core/src/flash-cards.ts'])).toEqual(['cheat-sheets', 'exercises', 'flash-cards', 'notes-on-the-staff'])
  expect(specsFor(['apps/web/src/pages/flash-cards/ui/FlashCard.vue'])).toEqual(['flash-cards'])
  expect(specsFor(['apps/web/src/shared/ui/icon/icons.ts'])).toEqual(['ui-kit'])
  expect(specsFor(['packages/core/src/chords-scales.ts'])).toEqual(['cheat-sheets'])
  expect(specsFor(['packages/engine/src/mark-added.ts'])).toEqual(['editor-symbols'])
  expect(specsFor(['packages/core/src/score-edit/play-in.ts'])).toEqual(['editor-play-in'])
  expect(
    specsFor([
      'apps/web/src/shared/lib/played-file.ts',
      'packages/core/src/score-edit/new-score.ts',
    ]),
  ).toEqual(['editor', 'editor-check', 'editor-marks', 'editor-selection', 'editor-symbols', 'export', 'library', 'practice'])
  expect(specsFor(['apps/web/src/shared/ui/bottom-sheet/BottomSheet.vue'])).toContain('export')
  expect(specsFor(['apps/web/src/shared/ui/chip/Chip.vue'])).toBe('all')
  expect(specsFor(['packages/engine/src/notation.ts'])).toBe('all')
  expect(
    specsFor([
      '.gitattributes',
      'dev/otel-collector.yaml',
      'scripts/lighthouse.mjs',
      'apps/web/dev-server/import-capture.ts',
      'packages/platform-web/src/pdf-renderer.ts',
    ]),
  ).toEqual(['import-pdf'])
  expect(
    specsFor([
      'apps/web/build/licences.ts',
      'scripts/licences.ts',
      'scripts/licences.test.ts',
      'apps/web/licences/parts.json',
      'apps/web/public/reader/LICENSE-CC-BY-4.0.txt',
      'apps/web/public/piano/splendid-grand-piano/PUBLIC-DOMAIN.txt',
    ]),
  ).toEqual(['settings'])
})
