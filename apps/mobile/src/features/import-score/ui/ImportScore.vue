<script setup lang="ts">
// Importing a score: the system file picker, then the progress and failure
// states in a bottom sheet (DESIGN.md, Screen-state patterns: Progress,
// Failure). The file is previewed before it is saved, as on the web phone:
// its first measures, title and composer (both editable), key, time,
// measures and staves, then Add to library; Cancel saves nothing. Import
// starts with a choice (ImportPhotos: a MusicXML file or photos of printed
// music). Several score files are imported one after another, until one is
// cancelled or fails. The page opens it with choose(), or one way in directly
// with chooseFile() or choosePhotos(); the Library's card reopens a reading of
// photos with openReading() and adds it with openScore(). importAgain() opens it
// for a piece already in the library: what is chosen or read is compared with
// its score (CompareScores) and replaces it, with all else about it kept.
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'nativescript-vue'
import type { PropertyChangeData } from '@nativescript/core'
import {
  baseName,
  fileLabel,
  ImportError,
  importScore,
  importSummary,
  isScoreFileName,
  type ChosenFile,
  type ConfirmImport,
  type ImportFailure,
  type ImportStep,
  type ImportSummary,
  type Piece,
  type PieceNames,
} from '@piano-staff/core'
import { importAgain as replaceScore } from '@piano-staff/core/score-edit'
import { useAdapters } from '@/shared/adapters'
import { backToRoot, showTab, taskIn } from '@/shared/lib/navigation'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon, type IconName } from '@/shared/ui/icon'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import CompareScores from './CompareScores.vue'
import ImportPhotos from './ImportPhotos.vue'
import { compareFile, type Compared } from '../model/again'
import { again, forgetPiece, isPdf, isPicture, usePhotoImport } from '../model/photos'

const props = defineProps<{
  /** the whole Library's import: offers Write from scratch too, and takes the
   * files other apps open this one with */
  write?: boolean
}>()
const emit = defineEmits<{
  write: []
  imported: [piece: Piece]
  /** the piece read from photos was added, to open */
  open: [piece: Piece]
  /** the piece has the score imported again; `undo` puts its old one back */
  replaced: [piece: Piece, undo: () => Promise<Piece>]
}>()

type State =
  | { kind: 'idle' }
  | { kind: 'working'; file: ChosenFile; step: ImportStep }
  | {
      kind: 'preview'
      file: ChosenFile
      size: string
      summary: ImportSummary
      details: PieceNames
      image: string
      done: (details: PieceNames | undefined) => void
    }
  | { kind: 'failed'; file: ChosenFile; reason: ImportFailure }
  | { kind: 'compare'; compared: Compared; saving?: boolean; failed?: boolean }

const STEPS: ImportStep[] = ['reading', 'checking', 'saving']
const adapters = useAdapters()
const { dark, paperClass } = useNotationPaper()
const state = ref<State>({ kind: 'idle' })
let cancel: AbortController | undefined

const open = computed(() => state.value.kind !== 'idle')
function close() {
  cancel?.abort()
  if (state.value.kind === 'preview') state.value.done(undefined)
  state.value = { kind: 'idle' }
}

// the preview shows what was read and waits for Add to library
const confirm: ConfirmImport = async ({ details, bytes, score }) => {
  if (state.value.kind !== 'working') return details
  const file = state.value.file
  const image = await adapters.thumbnails
    .preview(bytes, { dark: dark.value })
    .catch(() => '')
  if (state.value.kind !== 'working' || state.value.file !== file) return
  return new Promise((done) => {
    state.value = {
      kind: 'preview',
      file,
      size: fileLabel(file.name, bytes.byteLength),
      summary: importSummary(score),
      details: { ...details },
      image,
      done,
    }
  })
}

// what the preview says about the score, each only when the score says it;
// the phone words a marked tempo "51 bpm"
const facts = computed(() => {
  if (state.value.kind !== 'preview') return []
  const { key, meter, bars, bpm, parts } = state.value.summary
  const tempo = bpm ? `${bpm} bpm` : undefined
  const [instrument, ...staves] = parts.split(' · ')
  const time = meter ?? tempo
  return [
    ...(key ? [{ term: 'Key', value: key }] : []),
    ...(time
      ? [
          {
            term: 'Time',
            value: time,
            more: meter && tempo ? ` · ${tempo}` : undefined,
          },
        ]
      : []),
    { term: 'Measures', value: bars },
    {
      term: 'Parts',
      value: instrument!,
      more: staves.length ? ` · ${staves.join(' · ')}` : undefined,
    },
  ]
})
function type(field: 'title' | 'composer', e: PropertyChangeData) {
  if (state.value.kind === 'preview')
    state.value.details[field] = String(e.value)
}

function add() {
  if (state.value.kind !== 'preview') return
  const { file, details, done } = state.value
  state.value = { kind: 'working', file, step: 'saving' }
  done(details)
}

// ---- importing again ----

const { busy, clear } = usePhotoImport()
/** the piece a score file is chosen for, when its score is imported again */
const fileTarget = shallowRef<Piece>()
/** What is chosen next is a new score. */
function asNew() {
  fileTarget.value = undefined
  forgetPiece()
}
/** Imports a score in place of the piece's own. */
function importAgain(piece: Piece) {
  asNew()
  fileTarget.value = piece
  if (!busy.value) again.value = piece.id
  if (photos.value) photos.value.entry()
  else void chooseFile()
}
async function replace() {
  const s = state.value
  if (s.kind !== 'compare' || s.saving) return
  const { compared } = s
  state.value = { kind: 'compare', compared, saving: true }
  try {
    const { piece, undo } = await replaceScore(
      compared.piece.id,
      compared.next,
      adapters.scores,
    )
    if (!compared.file) clear()
    state.value = { kind: 'idle' }
    emit('replaced', piece, undo)
  } catch (error) {
    console.warn('Could not replace the score', error)
    state.value = { kind: 'compare', compared, failed: true }
  }
}
/** The new score is let go. */
function keepOld() {
  if (state.value.kind === 'compare' && !state.value.compared.file) clear()
  close()
}
/** Both are kept: the new one is added like any import. */
function addSeparately() {
  if (state.value.kind !== 'compare') return
  const { file } = state.value.compared
  close()
  fileTarget.value = undefined
  if (file) void importFile(file)
  else photos.value?.addAsNew()
}

/** Imports a score file; whether it was added to the library. */
async function importFile(file: ChosenFile) {
  cancel?.abort()
  const signal = (cancel = new AbortController()).signal
  state.value = { kind: 'working', file, step: 'reading' }
  const replaces = fileTarget.value
  try {
    if (replaces) {
      const compared = await compareFile(adapters, replaces.id, file, 'file', { signal })
      if (!signal.aborted)
        state.value = compared
          ? { kind: 'compare', compared: { ...compared, file } }
          : { kind: 'idle' }
      return false
    }
    const piece = await importScore(adapters, file, {
      signal,
      confirm,
      onStep: (step) => {
        if (!signal.aborted && state.value.kind === 'working')
          state.value = { kind: 'working', file, step }
      },
    })
    if (signal.aborted || !piece) return false
    state.value = { kind: 'idle' }
    emit('imported', piece)
    return true
  } catch (error) {
    if (signal.aborted) return false
    console.log(`[import] ${file.name}: ${String(error)}`)
    state.value = {
      kind: 'failed',
      file,
      reason: error instanceof ImportError ? error.reason : 'not-saved',
    }
    return false
  }
}

/** Imports files of any kind: the score files one after another, until one is
 * cancelled or fails, then the photos and PDFs together. */
async function importFiles(files: ChosenFile[]) {
  const printed = photos.value
    ? files.filter((f) => isPdf(f.name) || isPicture(f.name))
    : []
  // beside photos and PDFs, a file of another kind is left alone
  const scores = printed.length
    ? files.filter((f) => isScoreFileName(f.name))
    : files
  for (const file of scores) if (!(await importFile(file))) return
  if (printed.length) await photos.value?.addFiles(printed)
}

/** A file another app opened this one with: imported over whatever shows,
 * then found in the Library, unless that would end what the learner is in. */
async function takeOpened(file: ChosenFile) {
  close()
  asNew()
  if (!(await importFile(file)) || taskIn.value) return
  showTab('library')
  backToRoot('library')
}
let stopOpened: (() => void) | undefined
onMounted(() => {
  // a file that starts the app waits for the screen its sheet opens over
  if (props.write)
    setTimeout(() => {
      stopOpened = adapters.openedFiles((file) => void takeOpened(file))
    })
})
onUnmounted(() => stopOpened?.())

async function chooseFile() {
  close()
  await importFiles(await adapters.files.pickSeveral())
}

const stepLabel = (step: ImportStep, name: string) =>
  ({
    reading: `Reading ${name}`,
    checking: 'Laying out the score',
    saving: 'Saving to this phone',
  })[step]
const stepIndex = computed(() =>
  state.value.kind === 'working' ? STEPS.indexOf(state.value.step) : -1,
)

const failure = computed(() => {
  if (state.value.kind !== 'failed') return undefined
  const name = state.value.file.name
  const copy: Record<
    ImportFailure,
    {
      icon: IconName
      title: string
      body: string
      next: string
      action: string
    }
  > = {
    unreadable: {
      icon: 'triangle-alert',
      title: 'This file couldn’t be opened',
      body: `${name} looks damaged or incomplete, or it isn’t a MusicXML file. Nothing in your library was changed.`,
      next: 'Export it again from your notation app as MusicXML, then import it again.',
      action: 'Choose another file',
    },
    'storage-full': {
      icon: 'hard-drive',
      title: 'Not enough space on this phone',
      body: `There is no room to save ${name}. Nothing in your library was changed.`,
      next: 'Free up space on the phone, then try again.',
      action: 'Try again',
    },
    'not-saved': {
      icon: 'triangle-alert',
      title: 'The score couldn’t be saved',
      body: `Something went wrong while saving ${name}. Nothing in your library was changed.`,
      next: 'Try again in a moment.',
      action: 'Try again',
    },
  }
  return copy[state.value.reason]
})

function onFailureAction() {
  if (state.value.kind !== 'failed') return
  if (state.value.reason === 'unreadable') void chooseFile()
  else void importFile(state.value.file)
}

const photos = ref<InstanceType<typeof ImportPhotos>>()
defineExpose({
  // straight to a score file where photos can't be read
  choose() {
    asNew()
    if (photos.value) photos.value.entry()
    else void chooseFile()
  },
  importAgain,
  chooseFile() {
    asNew()
    return chooseFile()
  },
  choosePhotos: () => photos.value?.chooseFrom(),
  choosePdf: () => photos.value?.choosePdf(),
  openReading: () => photos.value?.openReading(),
  openScore: () => photos.value?.openScore(),
  signInToCarryOn: () => photos.value?.signInToCarryOn(),
})
</script>

<template>
  <!-- keyed by state: a sheet whose content changes height leaves its old
       frame drawn behind on Android, so failure opens a fresh sheet -->
  <BottomSheet
    :key="state.kind"
    :open="open"
    @update:open="(value: boolean) => value || close()"
  >
    <StackLayout v-if="state.kind === 'preview'">
      <GridLayout columns="*, auto, *" class="preview-head">
        <Label
          col="0"
          text="Cancel"
          class="preview-cancel"
          accessibilityRole="button"
          @tap="close"
        />
        <Label col="1" text="Import score" class="preview-title" />
      </GridLayout>
      <ScrollView class="preview-body">
        <StackLayout>
          <GridLayout columns="auto, *">
            <GridLayout col="0" class="preview-file-tile">
              <Icon name="file-text" :size="18" class="preview-file-glyph" />
            </GridLayout>
            <StackLayout col="1" class="preview-file">
              <Label :text="state.file.name" class="preview-file-name" />
              <Label :text="state.size" class="preview-meta" />
            </StackLayout>
          </GridLayout>
          <StackLayout orientation="horizontal" class="preview-steps">
            <Icon name="check" :size="14" class="preview-step-done" />
            <Label text="Read" class="preview-step preview-step-done" />
            <StackLayout class="preview-step-line" />
            <Icon name="check" :size="14" class="preview-step-done" />
            <Label text="Checked" class="preview-step preview-step-done" />
            <StackLayout class="preview-step-line" />
            <Label text="Preview" class="preview-step preview-step-now" />
          </StackLayout>
          <StaffThumbnail :class="['preview-paper', paperClass]">
            <StackLayout>
              <Image
                v-if="state.image"
                :src="state.image"
                height="104"
                stretch="aspectFit"
                accessibilityHidden="true"
              />
              <Label
                text="First system · measures 1–4"
                class="preview-caption"
              />
            </StackLayout>
          </StaffThumbnail>
          <Label text="Title" class="preview-label" />
          <TextField
            :text="state.details.title"
            accessibilityLabel="Title"
            testID="preview-title"
            returnKeyType="done"
            autocapitalizationType="sentences"
            class="preview-field"
            @textChange="(e: PropertyChangeData) => type('title', e)"
          />
          <Label text="Composer" class="preview-label" />
          <TextField
            :text="state.details.composer"
            accessibilityLabel="Composer"
            testID="preview-composer"
            returnKeyType="done"
            autocapitalizationType="words"
            class="preview-field"
            @textChange="(e: PropertyChangeData) => type('composer', e)"
          />
          <GridLayout columns="*, *" rows="auto, auto" class="preview-facts">
            <StackLayout
              v-for="(fact, i) in facts"
              :key="fact.term"
              :col="i % 2"
              :row="Math.floor(i / 2)"
              :class="[
                'preview-fact',
                { 'fact-left': i % 2 === 1, 'fact-top': i > 1 },
              ]"
            >
              <Label :text="fact.term" class="preview-meta" />
              <Label textWrap="true" class="preview-fact-value">
                <FormattedString>
                  <Span :text="fact.value" />
                  <Span
                    v-if="fact.more"
                    :text="fact.more"
                    class="preview-fact-more"
                  />
                </FormattedString>
              </Label>
            </StackLayout>
          </GridLayout>
        </StackLayout>
      </ScrollView>
      <Button label="Add to library" class="preview-add" @press="add" />
    </StackLayout>

    <StackLayout v-else-if="state.kind === 'working'">
      <Label
        :text="`Importing ${baseName(state.file.name)}`"
        textWrap="true"
        class="sheet-title"
      />
      <Label
        text="Long scores take a few seconds."
        textWrap="true"
        class="import-lead"
      />
      <GridLayout
        v-for="(step, i) in STEPS"
        :key="step"
        columns="auto, *"
        class="import-step"
      >
        <Icon
          col="0"
          :name="
            i < stepIndex
              ? 'check'
              : i === stepIndex
                ? 'loader-circle'
                : 'circle'
          "
          :size="18"
          :class="[
            'import-step-glyph',
            i < stepIndex ? 'done' : i === stepIndex ? 'current' : 'waiting',
          ]"
        />
        <Label
          col="1"
          :text="stepLabel(step, state.file.name)"
          :class="['import-step-label', { current: i === stepIndex }]"
        />
      </GridLayout>
      <GridLayout columns="*" class="import-track">
        <StackLayout
          class="import-fill"
          horizontalAlignment="left"
          :width="`${((stepIndex + 1) / (STEPS.length + 1)) * 100}%`"
        />
      </GridLayout>
      <Button
        kind="ghost"
        label="Cancel"
        class="import-action"
        @press="close"
      />
    </StackLayout>

    <CompareScores
      v-else-if="state.kind === 'compare'"
      :title="state.compared.piece.title"
      :comparison="state.compared.comparison"
      :saving="state.saving"
      :failed="state.failed"
      @replace="replace"
      @separate="addSeparately"
      @keep="keepOld"
    />

    <StackLayout v-else-if="failure">
      <GridLayout columns="auto, *">
        <GridLayout col="0" class="import-alert-tile">
          <Icon :name="failure.icon" :size="18" class="import-alert-glyph" />
        </GridLayout>
        <Label
          col="1"
          :text="failure.title"
          textWrap="true"
          class="import-alert-title"
        />
      </GridLayout>
      <Label :text="failure.body" textWrap="true" class="import-body" />
      <Label :text="failure.next" textWrap="true" class="import-next" />
      <Button
        :label="failure.action"
        class="import-action"
        @press="onFailureAction"
      />
    </StackLayout>
  </BottomSheet>
  <ImportPhotos
    v-if="adapters.photoReader.maestros.length"
    ref="photos"
    :write="write && !fileTarget"
    :againFor="fileTarget?.title"
    @files="importFiles"
    @unreadable="importFile"
    @write="emit('write')"
    @imported="(piece: Piece) => emit('imported', piece)"
    @open="(piece: Piece) => emit('open', piece)"
    @compare="(compared: Compared) => (state = { kind: 'compare', compared })"
  />
</template>

<style>
.preview-head {
  height: 44;
  margin: -2 0 10 0;
}
.preview-cancel {
  font-size: 17;
  color: var(--accent);
  vertical-align: center;
}
.preview-title {
  font-family: Figtree-Bold;
  font-size: 17;
  color: var(--ink);
  vertical-align: center;
}
.preview-file-tile {
  width: 40;
  height: 40;
  border-radius: 8;
  background-color: var(--accent-soft);
}
.preview-file-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.preview-file {
  margin-left: 12;
  vertical-align: center;
}
.preview-file-name {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.preview-meta {
  font-size: 13;
  color: var(--ink-2);
}
.preview-steps {
  margin-top: 10;
}
.preview-step {
  margin-left: 4;
  font-family: Figtree-SemiBold;
  font-size: 13;
  vertical-align: center;
}
.preview-step-done {
  color: var(--ok);
  vertical-align: center;
}
.preview-step-now {
  margin-left: 0;
  color: var(--accent);
}
.preview-step-line {
  width: 16;
  height: 1;
  margin: 0 8;
  background-color: var(--hair-strong);
  vertical-align: center;
}
.preview-paper {
  margin-top: 14;
  padding: 4 8 8 8;
}
.preview-caption {
  margin: 6 4 0 4;
  font-size: 12;
  color: var(--ink-2);
}
.preview-label {
  margin-top: 16;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.preview-label + .preview-field {
  margin-top: 6;
}
.preview-field {
  height: 44;
  margin-top: 6;
  padding: 0 12;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--card);
  font-family: Figtree-Medium;
  font-size: 17;
  color: var(--ink);
}
.preview-field:focus {
  border-color: var(--accent);
}
.preview-facts {
  margin-top: 16;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
}
.preview-fact {
  min-height: 56;
  padding: 8 14;
}
.fact-left {
  border-left-width: 1;
  border-color: var(--hair);
}
.fact-top {
  border-top-width: 1;
  border-color: var(--hair);
}
.preview-fact-value {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.preview-fact-more {
  font-family: Figtree-Regular;
  color: var(--ink-2);
}
.preview-add {
  margin-top: 10;
}
.import-lead {
  margin-top: -6;
  margin-bottom: 16;
  font-size: 15;
  color: var(--ink-2);
}
.import-step {
  margin-bottom: 12;
}
.import-step-glyph {
  vertical-align: center;
}
.import-step-glyph.done {
  color: var(--ok);
}
.import-step-glyph.current {
  color: var(--accent);
  /* the Button's spinner keyframes */
  animation-name: btn-spin;
  animation-duration: 0.9s;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}
.import-step-glyph.waiting {
  color: var(--hair-strong);
}
.import-step-label {
  margin-left: 12;
  font-size: 15;
  color: var(--ink-2);
  vertical-align: center;
}
.import-step-label.current {
  font-family: Figtree-SemiBold;
  color: var(--ink);
}
.import-track {
  height: 6;
  margin-top: 8;
  border-radius: 3;
  background-color: var(--track);
}
.import-fill {
  height: 6;
  border-radius: 3;
  background-color: var(--accent);
}
.import-action {
  margin-top: 20;
}
.import-alert-tile {
  width: 36;
  height: 36;
  border-radius: 8;
  background-color: var(--warn-soft);
}
.import-alert-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--warn);
}
.import-alert-title {
  margin-left: 12;
  font-family: Figtree-Bold;
  font-size: 19;
  letter-spacing: -0.015;
  color: var(--ink);
  vertical-align: center;
}
.import-body {
  margin-top: 12;
  font-size: 15;
  color: var(--ink-2);
}
.import-next {
  margin-top: 12;
  font-size: 15;
  color: var(--ink);
}
</style>
