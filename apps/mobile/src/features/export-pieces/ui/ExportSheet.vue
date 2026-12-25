<script setup lang="ts">
// The export sheet (DESIGN.md, Export), as on the web phone. Choosing, a
// full-height sheet 56pt from the top: Cancel and the title in its header,
// the six formats as one list (page images with PNG | SVG), and pinned to
// the bottom the note naming what you'll get over one full-width Share…,
// which makes the file and hands it to the Android share sheet. One piece exports while the button
// shows the busy state, and the sheet closes on the file; formats that fail
// keep it open with a notice and the failed rows marked, while the ones that
// worked were already shared, so Try again makes only what is still
// missing. Several pieces show real progress (Stop, Close); closed, the
// export goes on and the Library shows it. Done with failures, it lists
// them with a way to export those again. The app shell holds the one
// instance; the Library ends choosing pieces once their export starts.
import { computed, nextTick, ref, watch } from 'nativescript-vue'
import { Screen } from '@nativescript/core'
import {
  EXPORT_FORMATS,
  FORMAT_NAMES,
  exportSummary,
  readExportFormats,
  sizeLabel,
  type ExportFailure,
  type ExportFormat,
  type ExportJob,
  type Piece,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Icon, type IconName } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'
import {
  dismissExport,
  exportPieces,
  openExport,
  stopExport,
  useExportJob,
  useExportRequest,
  useExportSheet,
} from '../model/export'

const adapters = useAdapters()
const open = useExportSheet()
const job = useExportJob()
const pieces = useExportRequest()

const stored = usePreference('exportFormats')
const image = usePreference('exportImage')
const chosen = ref<ExportFormat[]>(readExportFormats(stored.value))
/** the one piece's export under way */
const busy = ref(false)
/** formats that failed for the one piece */
const failed = ref<ExportFormat[]>([])
/** formats of the one piece already shared while the sheet was open */
const made = ref<ExportFormat[]>([])

watch(open, (now) => {
  if (now && !busy.value) {
    chosen.value = readExportFormats(stored.value)
    failed.value = []
    made.value = []
  }
})

// the choosing sheet's content: the screen less the 56pt above the sheet,
// the status bar's 28 the screen height counts, and the sheet's grab handle
// and padding (SheetPage)
const fullHeight = Screen.mainScreen.heightDIPs - 56 - 28 - 23 - 34

const FORMATS: Record<ExportFormat, { icon: IconName; what: string }> = {
  pdf: { icon: 'file-text', what: 'Printable A4 pages, as Print shows them' },
  musicxml: {
    icon: 'file-music',
    what: '.musicxml · opens in most notation apps',
  },
  mxl: { icon: 'file-archive', what: '.mxl · the same, smaller' },
  midi: {
    icon: 'keyboard-music',
    what: '.mid · the notes for any music app or keyboard; no notation',
  },
  mei: {
    icon: 'code-xml',
    what: '.mei · for music research and archive tools',
  },
  images: { icon: 'image', what: 'One file per page · A4 at 150 dpi' },
}
const IMAGE_TYPES = [
  { value: 'png', label: 'PNG' },
  { value: 'svg', label: 'SVG' },
]

/** several pieces' export under way or ended with failures */
const several = computed(() => {
  const j = job.value
  return j && j.pieces.length > 1 ? j : undefined
})
const view = computed(() =>
  !several.value
    ? 'choose'
    : several.value.status === 'exporting'
      ? 'exporting'
      : 'done',
)

const title = computed(() => {
  const j = several.value
  if (view.value === 'exporting') return `Exporting ${j!.pieces.length} pieces`
  if (view.value === 'done') {
    const whole = j!.pieces.filter(
      (p) => !j!.failures.some((f) => f.piece === p),
    ).length
    return j!.saved
      ? `Exported ${whole} of ${j!.pieces.length} pieces`
      : `Couldn’t export ${j!.pieces.length} pieces`
  }
  return pieces.value.length === 1
    ? `Export ${pieces.value[0]!.title}`
    : `Export ${pieces.value.length} pieces`
})

/** what the next export makes: for the one piece, what isn't made yet */
const toMake = computed(() =>
  chosen.value.filter((f) => !made.value.includes(f)),
)
const summary = computed(() =>
  exportSummary(
    pieces.value.map((p) => p.title),
    toMake.value.length ? toMake.value : chosen.value,
    image.value,
    new Date(),
  ),
)
const note = computed(
  () => `${summary.value} · send it with Mail, or save it to Files`,
)

function toggle(format: ExportFormat) {
  const on = !chosen.value.includes(format)
  chosen.value = EXPORT_FORMATS.filter((f) =>
    f === format ? on : chosen.value.includes(f),
  )
}

/** "PDF", "PDF and MIDI", "PDF, MIDI and MEI" */
const listed = (formats: ExportFormat[]) => {
  const names = formats.map((f) => FORMAT_NAMES[f])
  return names.length > 1
    ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
    : (names[0] ?? '')
}
const pagesFormat = (f: ExportFormat) => f === 'pdf' || f === 'images'

/** the one piece's notice: what couldn't be made, what was still shared,
 * and the way out */
const errorLine = computed(() => {
  const formats = failed.value
  const what = `The ${listed(formats)} couldn’t be made`
  const pages = formats.every(pagesFormat)
  if (made.value.length) {
    const saved = `${listed(made.value)} ${made.value.length > 1 ? 'were' : 'was'} shared`
    const them = formats.length > 1 ? 'them' : 'it'
    return `${what}${pages ? ': its pages couldn’t be drawn' : ' from this score'}. The ${saved}; try the ${listed(formats)} again, or untick ${them}.`
  }
  if (pages)
    return `${what}: its pages couldn’t be drawn. Try again, or export ${formats.includes('images') ? 'MusicXML' : 'page images'}.`
  return `${what} from this score. Try again, or choose another format.`
})

async function start() {
  if (!toMake.value.length || busy.value) return
  stored.value = chosen.value.join(',')
  const list = pieces.value
  if (list.length > 1) {
    void exportPieces(adapters, list, chosen.value, image.value, {
      share: true,
    }).then((done) => {
      // all made: the file is all there is
      if (
        done.status === 'done' &&
        !done.failures.length &&
        job.value === done
      ) {
        dismissExport()
        open.value = false
      }
    })
    return
  }
  busy.value = true
  const formats = toMake.value
  const done = await exportPieces(adapters, list, formats, image.value, {
    share: true,
  })
  busy.value = false
  settleOne(done, formats)
}

/** The one piece's export ended: what failed stays, what was shared is made. */
function settleOne(done: ExportJob, formats: ExportFormat[]) {
  failed.value = done.failures.map((f) => f.format)
  const worked = formats.filter((f) => !failed.value.includes(f))
  if (job.value?.pieces === done.pieces) dismissExport()
  if (done.saved) made.value = [...made.value, ...worked]
  if (!failed.value.length) open.value = false
}

/** the failures by piece: "Prelude in C major · PDF" and the line on why */
const failures = computed(() => {
  const j = several.value
  if (!j) return []
  const byPiece = new Map<Piece, ExportFailure[]>()
  for (const f of j.failures)
    byPiece.set(f.piece, [...(byPiece.get(f.piece) ?? []), f])
  return [...byPiece].map(([piece, list]) => {
    const formats = list.map((f) => f.format)
    const kept = j.saved ? j.formats.filter((f) => !formats.includes(f)) : []
    const why = formats.every(pagesFormat)
      ? 'Its pages couldn’t be drawn.'
      : `Its ${listed(formats)} couldn’t be made from its score.`
    return {
      piece,
      formats,
      label: `${piece.title} · ${listed(formats)}`,
      body: kept.length
        ? `${why} Its ${listed(kept)} ${kept.length > 1 ? 'are' : 'is'} in the .zip; try the ${listed(formats)} again on ${formats.length > 1 ? 'their' : 'its'} own.`
        : `${why} Try it again on its own.`,
    }
  })
})
const again = computed(() => {
  const list = failures.value
  return list.length === 1
    ? `Export ${list[0]!.piece.title} again`
    : `Export ${list.length} pieces again`
})
async function exportAgain() {
  const list = failures.value
  dismissExport()
  openExport(list.map((x) => x.piece))
  chosen.value = EXPORT_FORMATS.filter((f) =>
    list.some((x) => x.formats.includes(f)),
  )
  await nextTick()
  await start()
}

function done() {
  dismissExport()
  open.value = false
}
function stop() {
  stopExport()
  open.value = false
}

const current = computed(() => {
  const j = several.value
  if (!j?.current) return undefined
  return {
    count: `${j.current.piece} of ${j.pieces.length}`,
    what: `${j.current.title} · ${FORMAT_NAMES[j.current.format]}`,
  }
})
const savedLine = computed(() => {
  const s = several.value?.saved
  if (!s) return ''
  return `${s.shared ? 'Shared' : 'Downloaded'} · ${s.files} ${s.files === 1 ? 'file' : 'files'} · ${sizeLabel(s.bytes)}`
})
</script>

<template>
  <!-- keyed by view: a sheet whose content changes height leaves its old
       frame drawn behind on Android, so each view opens a fresh sheet -->
  <BottomSheet :key="view" v-model:open="open">
    <!-- choosing the formats -->
    <GridLayout
      v-if="view === 'choose'"
      rows="auto, *, auto"
      :height="fullHeight"
    >
      <GridLayout row="0" columns="auto, *" class="export-head">
        <Label
          col="0"
          text="Cancel"
          class="export-cancel"
          accessibilityRole="button"
          @tap="open = false"
        />
        <Label col="1" :text="title" maxLines="1" class="export-head-title" />
      </GridLayout>
      <ScrollView row="1">
        <StackLayout>
          <Label
            text="Choose one or more formats. The files stay on this device until you send them."
            textWrap="true"
            class="export-lead"
          />
          <GridLayout
            v-if="failed.length"
            columns="auto, *"
            class="export-alert"
            accessibilityRole="alert"
          >
            <Icon
              col="0"
              name="triangle-alert"
              :size="18"
              class="export-warn"
            />
            <Label
              col="1"
              :text="errorLine"
              textWrap="true"
              class="export-alert-text"
            />
          </GridLayout>
          <StackLayout class="export-list" accessibilityLabel="Formats">
            <GridLayout
              v-for="(format, i) in EXPORT_FORMATS"
              :key="format"
              columns="auto, auto, *, auto"
              :class="[
                'export-row',
                {
                  'export-row-on': chosen.includes(format),
                  'export-row-first': i === 0,
                  'export-row-last': i === EXPORT_FORMATS.length - 1,
                },
              ]"
              accessible="true"
              accessibilityRole="checkbox"
              :accessibilityLabel="FORMAT_NAMES[format]"
              :accessibilityState="
                chosen.includes(format) ? 'checked' : 'unchecked'
              "
              :isEnabled="!busy"
              :testID="`format-${format}`"
              @tap="toggle(format)"
            >
              <Checkbox col="0" :checked="chosen.includes(format)" />
              <GridLayout
                col="1"
                :class="[
                  'export-tile',
                  { 'export-tile-on': chosen.includes(format) },
                ]"
              >
                <Icon
                  :name="FORMATS[format].icon"
                  :size="18"
                  class="export-tile-glyph"
                />
              </GridLayout>
              <StackLayout col="2" class="export-text">
                <Label :text="FORMAT_NAMES[format]" class="export-name" />
                <Label
                  :text="FORMATS[format].what"
                  textWrap="true"
                  class="export-what"
                />
              </StackLayout>
              <StackLayout
                v-if="failed.includes(format)"
                col="3"
                orientation="horizontal"
                class="export-failed"
              >
                <Icon name="triangle-alert" :size="16" class="export-warn" />
                <Label text="Couldn’t export" class="export-failed-text" />
              </StackLayout>
              <SegmentedControl
                v-else-if="format === 'images'"
                col="3"
                :modelValue="image"
                :items="IMAGE_TYPES"
                accessibilityLabel="Page image type"
                @update:modelValue="image = $event as 'png' | 'svg'"
              />
            </GridLayout>
          </StackLayout>
        </StackLayout>
      </ScrollView>
      <StackLayout row="2">
        <Label :text="note" textWrap="true" class="export-note" />
        <Button
          :label="failed.length ? 'Try again' : 'Share…'"
          :loading="busy"
          :disabled="!toMake.length"
          class="export-action"
          @press="start"
        />
      </StackLayout>
    </GridLayout>

    <!-- several pieces under way -->
    <StackLayout v-else-if="view === 'exporting'">
      <Label :text="title" textWrap="true" class="export-title" />
      <GridLayout columns="*, auto" class="export-progress-line">
        <Label col="0" class="export-lead">
          <FormattedString v-if="current">
            <Span :text="current.count" class="export-count" />
            <Span :text="` · ${current.what}`" />
          </FormattedString>
          <FormattedString v-else>
            <Span text="Packing the .zip" />
          </FormattedString>
        </Label>
        <Label
          col="1"
          :text="`${Math.round(several!.share * 100)}%`"
          class="export-percent"
        />
      </GridLayout>
      <GridLayout
        class="export-track"
        accessibilityLabel="Exporting"
        :accessibilityValue="`${Math.round(several!.share * 100)}%`"
      >
        <StackLayout
          class="export-track-fill"
          horizontalAlignment="left"
          :width="`${Math.round(several!.share * 100)}%`"
        />
      </GridLayout>
      <Label
        text="When the .zip is ready, the share panel opens so you can send it with Mail or save it to Files. You can leave this screen; exporting goes on."
        textWrap="true"
        class="export-meta export-gap"
      />
      <GridLayout columns="*, 10, *" class="export-pair">
        <Button col="0" kind="ghost" label="Stop" @press="stop" />
        <Button col="2" label="Close" @press="open = false" />
      </GridLayout>
    </StackLayout>

    <!-- several pieces, some failed -->
    <StackLayout v-else>
      <Label :text="title" textWrap="true" class="export-title" />
      <GridLayout v-if="several!.saved" columns="auto, *" class="export-saved">
        <GridLayout col="0" class="export-tile export-tile-on">
          <Icon name="download" :size="18" class="export-tile-glyph" />
        </GridLayout>
        <StackLayout col="1" class="export-text">
          <Label :text="several!.saved.name" class="export-name" />
          <Label :text="savedLine" class="export-what" />
        </StackLayout>
      </GridLayout>
      <GridLayout
        v-for="f in failures"
        :key="f.piece.id"
        columns="auto, *"
        class="export-alert"
      >
        <Icon col="0" name="triangle-alert" :size="18" class="export-warn" />
        <StackLayout col="1">
          <Label :text="f.label" textWrap="true" class="export-failure" />
          <Label :text="f.body" textWrap="true" class="export-alert-text" />
        </StackLayout>
      </GridLayout>
      <GridLayout columns="*, 10, *" class="export-pair">
        <Button col="0" kind="ghost" :label="again" @press="exportAgain" />
        <Button col="2" label="Done" @press="done" />
      </GridLayout>
    </StackLayout>
  </BottomSheet>
</template>

<style>
.export-title {
  margin-bottom: 4;
  font-family: Figtree-Bold;
  font-size: 18;
  color: var(--ink);
  text-align: center;
}
.export-head {
  height: 44;
  margin: -2 0 10 0;
}
.export-cancel {
  font-size: 17;
  color: var(--accent);
  vertical-align: center;
}
.export-head-title {
  margin: 0 8 0 22;
  font-family: Figtree-Bold;
  font-size: 17;
  color: var(--ink);
  vertical-align: center;
}
.export-lead {
  font-size: 14;
  color: var(--ink-2);
}
.export-alert {
  margin-top: 14;
  padding: 10 12;
  border-radius: 8;
  background-color: var(--warn-soft);
}
.export-warn {
  margin-right: 10;
  color: var(--warn);
}
.export-alert-text {
  font-size: 13;
  color: var(--ink);
}
.export-failure {
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--warn);
}
.export-list {
  clip-to-bounds: true;
  margin-top: 14;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.export-row {
  min-height: 56;
  padding: 8 14;
  border-top-width: 1;
  border-color: var(--hair);
}
.export-row-first {
  border-top-width: 0;
  /* Android doesn't clip a chosen row's fill to the list's corners */
  border-radius: 11 11 0 0;
}
.export-row-last {
  border-radius: 0 0 11 11;
}
.export-row-on {
  background-color: var(--accent-soft);
}
.export-tile {
  width: 32;
  height: 32;
  margin: 0 12;
  border-radius: 8;
  background-color: var(--thumb);
}
.export-tile-on {
  background-color: var(--card);
}
.export-tile-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink-2);
}
.export-tile-on .export-tile-glyph {
  color: var(--accent);
}
.export-text {
  vertical-align: center;
}
.export-name {
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.export-what {
  font-size: 13;
  color: var(--ink-2);
}
.export-failed {
  vertical-align: center;
}
.export-failed-text {
  margin-left: 6;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--warn);
}
.export-note {
  margin-top: 14;
  font-size: 13;
  color: var(--ink-2);
  text-align: center;
}
.export-action {
  margin-top: 10;
}
.export-progress-line {
  margin-top: 4;
}
.export-count {
  font-family: Figtree-Bold;
  color: var(--ink);
}
.export-percent {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink);
}
.export-track {
  height: 6;
  margin-top: 10;
  border-radius: 3;
  background-color: var(--track);
}
.export-track-fill {
  border-radius: 3;
  background-color: var(--accent);
}
.export-meta {
  font-size: 13;
  color: var(--ink-2);
}
.export-gap {
  margin-top: 14;
}
.export-saved {
  margin-top: 8;
}
.export-pair {
  margin-top: 16;
}
</style>
