<script setup lang="ts">
// The export dialog (DESIGN.md, Export), a full-height sheet on phone.
// Choosing: the six formats as one list (page images with PNG | SVG), the
// footer naming what you'll get. Share… hands the file to the system share
// panel and shows only where the system takes that file: on desktop beside
// Download, on touch devices (phone and tablet) as the only action; where
// nothing can share, Download stands alone and the note says the file goes
// to the downloads. One piece exports while its button shows the busy
// state, and the dialog closes on the file; formats that fail keep it open
// with a notice and the failed rows marked, while the ones that worked are
// already saved, so Try again makes only what is still missing. Several
// pieces show real progress here (a short sheet on phone); closed, the
// export goes on and the Library shows it. Done with failures, it lists
// them with a way to export those again. An export that outlived the tap
// allowing the share panel shows its file as "Ready to share" with Share…
// for a fresh tap (and Download beside it on desktop and tablet); closing
// it drops the file.
import { computed, nextTick, ref, watch } from 'vue'
import {
  EXPORT_FORMATS,
  FORMAT_NAMES,
  exportSummary,
  readExportFormats,
  sizeLabel,
  type ExportFormat,
  type Piece,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import { useOnPhone } from '@/shared/lib/on-phone'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog } from '@/shared/ui/dialog'
import { Icon, type IconName } from '@/shared/ui/icon'
import { ProgressTrack } from '@/shared/ui/progress-track'
import { SegmentedControl } from '@/shared/ui/segmented'
import {
  dismissExport,
  exportPieces,
  openExport,
  shareReady,
  stopExport,
  useExportDialog,
  useExportRequest,
  useExportJob,
  type ExportFailure,
  type ExportJob,
} from '../model/export'

const emit = defineEmits<{ started: [] }>()

const adapters = useAdapters()
const open = useExportDialog()
const job = useExportJob()
const pieces = useExportRequest()
const sheet = useOnPhone()
/** phone and tablet: Share… is the one action where the system shares */
const touch = matchMedia('(pointer: coarse)').matches

const stored = usePreference('exportFormats')
const image = usePreference('exportImage')
const chosen = ref<ExportFormat[]>(readExportFormats(stored.value))
/** the action under way for the one piece */
const busy = ref<'download' | 'share'>()
/** formats that failed for the one piece */
const failed = ref<ExportFormat[]>([])
/** formats of the one piece already saved while the dialog was open */
const made = ref<ExportFormat[]>([])
/** where they went */
const madeShared = ref(false)

watch(open, (now) => {
  // closing Ready to share drops its file
  if (!now && job.value?.ready) dismissExport()
  if (now && !busy.value) {
    chosen.value = readExportFormats(stored.value)
    failed.value = []
    made.value = []
  }
})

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
  job.value?.ready
    ? 'ready'
    : !several.value
    ? 'choose'
    : several.value.status === 'exporting'
      ? 'exporting'
      : 'done',
)

const title = computed(() => {
  const j = several.value
  if (view.value === 'ready') return 'Ready to share'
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

/** what the next export makes: for the one piece, what isn't saved yet */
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
/** the system share panel takes the file this makes */
const canShare = computed(() =>
  adapters.exporter.canShare(summary.value.split(' · ')[0]!),
)
const note = computed(() =>
  !canShare.value
    ? `${summary.value} · goes to your downloads`
    : sheet.value
      ? `${summary.value} · send it with Mail, or save it to Files`
      : summary.value,
)

function toggle(format: ExportFormat, on: boolean) {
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

/** the one piece's notice: what couldn't be made, what was still saved,
 * and the way out */
const errorLine = computed(() => {
  const formats = failed.value
  const what = `The ${listed(formats)} couldn’t be made`
  const pages = formats.every(pagesFormat)
  if (made.value.length) {
    const saved = `${listed(made.value)} ${madeShared.value ? `${made.value.length > 1 ? 'were' : 'was'} shared` : 'downloaded'}`
    const them = formats.length > 1 ? 'them' : 'it'
    return `${what}${pages ? ': its pages couldn’t be drawn' : ' from this score'}. The ${saved}; try the ${listed(formats)} again, or untick ${them}.`
  }
  if (pages)
    return `${what}: its pages couldn’t be drawn. Try again, or export ${formats.includes('images') ? 'MusicXML' : 'page images'}.`
  return `${what} from this score. Try again, or choose another format.`
})

async function start(share = false) {
  if (!toMake.value.length || busy.value) return
  stored.value = chosen.value.join(',')
  const list = pieces.value
  emit('started')
  if (list.length > 1) {
    void exportPieces(adapters, list, chosen.value, image.value, {
      share,
    }).then((done) => {
      // all made: the file is all there is
      if (
        done.status === 'done' &&
        !done.failures.length &&
        !done.ready &&
        job.value === done
      ) {
        dismissExport()
        open.value = false
      }
    })
    return
  }
  busy.value = share ? 'share' : 'download'
  const formats = toMake.value
  const done = await exportPieces(adapters, list, formats, image.value, {
    share,
  })
  busy.value = undefined
  settleOne(done, formats)
}

/** the one piece's formats in the file that is ready to share */
let readyFormats: ExportFormat[] = []
/** The one piece's export ended: what failed stays, what was saved is made. */
function settleOne(done: ExportJob, formats: ExportFormat[]) {
  failed.value = done.failures.map((f) => f.format)
  const worked = formats.filter((f) => !failed.value.includes(f))
  if (done.ready) {
    readyFormats = worked
    return
  }
  if (job.value?.pieces === done.pieces) dismissExport()
  if (done.saved) {
    made.value = [...made.value, ...worked]
    madeShared.value = !!done.saved.shared
  }
  if (!failed.value.length) open.value = false
}

/** Ready to share: the fresh tap opens the share panel, or Download keeps
 * the file. */
async function shareNow(download = false) {
  if (busy.value) return
  busy.value = download ? 'download' : 'share'
  await shareReady(adapters.exporter, { download })
  busy.value = undefined
  const done = job.value
  if (!done || done.ready) return
  if (done.pieces.length === 1) settleOne(done, readyFormats)
  else if (!done.failures.length) {
    dismissExport()
    open.value = false
  }
}
const readyLine = computed(() => {
  const r = job.value?.ready
  if (!r) return ''
  const n = job.value!.pieces.length
  return `${n > 1 ? `${n} pieces · ` : ''}${r.files} ${r.files === 1 ? 'file' : 'files'} · ${sizeLabel(r.file.data.byteLength)}`
})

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
  const share = !!several.value?.saved?.shared
  dismissExport()
  openExport(list.map((x) => x.piece))
  chosen.value = EXPORT_FORMATS.filter((f) =>
    list.some((x) => x.formats.includes(f)),
  )
  await nextTick()
  await start(share)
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
const exportingLine = computed(() => {
  const j = several.value!
  if (sheet.value && canShare.value)
    return 'When the .zip is ready, the share panel opens so you can send it with Mail or save it to Files. You can leave this screen; exporting goes on.'
  const what =
    j.formats.length > 1
      ? `${listed(j.formats)} for each piece`
      : `${listed(j.formats)} of each piece`
  return `${what}, in one .zip. Close this any time: exporting goes on, and the file downloads when it’s ready.`
})
const savedLine = computed(() => {
  const s = several.value?.saved
  if (!s) return ''
  return `${s.shared ? 'Shared' : 'Downloaded'} · ${s.files} ${s.files === 1 ? 'file' : 'files'} · ${sizeLabel(s.bytes)}`
})
</script>

<template>
  <component
    :is="sheet ? BottomSheet : Dialog"
    v-model:open="open"
    :title="title"
    v-bind="
      sheet
        ? {
            full: view === 'choose',
            header: view === 'ready',
            center: true,
            titleClass: 'text-section',
          }
        : { width: view !== 'choose' ? 560 : touch ? 640 : 620 }
    "
  >
    <!-- choosing the formats -->
    <template v-if="view === 'choose'">
      <p class="text-control text-ink-2">
        Choose one or more formats. The files stay on this device{{
          touch ? ' until you send them' : ''
        }}.
      </p>
      <div
        v-if="failed.length"
        role="alert"
        class="mt-3.5 flex items-start gap-2.5 rounded-control bg-warn-soft px-3 py-2.5"
      >
        <Icon name="triangle-alert" :size="18" class="text-warn" />
        <p class="text-meta text-ink">{{ errorLine }}</p>
      </div>
      <ul
        aria-label="Formats"
        class="mt-3.5 divide-y divide-hair overflow-hidden rounded-card border border-hair bg-card"
      >
        <li
          v-for="format in EXPORT_FORMATS"
          :key="format"
          :class="[
            'flex min-h-14 items-center gap-3 px-3.5 py-2',
            chosen.includes(format) && 'bg-accent-soft',
            !sheet && format === 'images' && 'max-[439px]:flex-wrap max-[439px]:justify-end',
          ]"
        >
          <label
            :class="!sheet && format === 'images' && 'max-[439px]:basis-full'"
            class="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
          >
            <Checkbox
              :model-value="chosen.includes(format)"
              :aria-label="FORMAT_NAMES[format]"
              :disabled="!!busy"
              @update:model-value="toggle(format, !!$event)"
            />
            <span
              :class="[
                'grid size-8 shrink-0 place-items-center rounded-control',
                chosen.includes(format)
                  ? 'bg-card text-accent'
                  : 'bg-thumb text-ink-2',
              ]"
            >
              <Icon :name="FORMATS[format].icon" :size="18" />
            </span>
            <span class="min-w-0 flex-1">
              <span
                class="block text-body leading-[1.3] font-semibold text-ink"
                >{{ FORMAT_NAMES[format] }}</span
              >
              <span class="block text-meta leading-[1.3] text-ink-2">{{
                FORMATS[format].what
              }}</span>
            </span>
          </label>
          <span
            v-if="failed.includes(format)"
            class="flex shrink-0 items-center gap-1.5 text-meta font-semibold text-warn"
          >
            <Icon name="triangle-alert" :size="16" />
            Couldn’t export
          </span>
          <SegmentedControl
            v-else-if="format === 'images'"
            v-model="image"
            :items="IMAGE_TYPES"
            aria-label="Page image type"
          />
        </li>
      </ul>
    </template>

    <!-- several pieces under way -->
    <template v-else-if="view === 'exporting'">
      <p class="flex items-baseline gap-2 text-control text-ink-2">
        <span class="min-w-0 flex-1 truncate">
          <template v-if="current"
            ><b class="font-bold text-ink">{{ current.count }}</b> ·
            {{ current.what }}</template
          ><template v-else>Packing the .zip</template>
        </span>
        <span class="text-meta font-semibold text-ink tabular-nums"
          >{{ Math.round(several!.share * 100) }}%</span
        >
      </p>
      <ProgressTrack :value="several!.share" label="Exporting" class="mt-2.5" />
      <p class="mt-3.5 text-meta text-ink-2">{{ exportingLine }}</p>
    </template>

    <!-- made, waiting for a fresh tap to share -->
    <template v-else-if="view === 'ready'">
    <div class="flex items-center gap-2.5" :class="sheet && 'mt-2'">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
      >
        <Icon name="file-archive" :size="18" />
      </span>
      <span class="min-w-0">
        <span
          class="block text-body leading-[1.3] font-semibold break-words text-ink"
          >{{ job!.ready!.file.name }}</span
        >
        <span class="block text-meta leading-[1.3] text-ink-2">{{
          readyLine
        }}</span>
      </span>
    </div>
    <p class="mt-3.5 text-meta text-ink-2">
      {{
        sheet
          ? 'Tap Share to send it with Mail or save it to Files.'
          : 'It took a moment to make, so the browser needs another tap to open the share panel.'
      }}
    </p>
    </template>

    <!-- several pieces, some failed -->
    <template v-else>
      <div v-if="several!.saved" class="flex items-center gap-2.5">
        <span
          class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
        >
          <Icon name="download" :size="18" />
        </span>
        <span class="min-w-0">
          <span
            class="block truncate text-body leading-[1.3] font-semibold text-ink"
            >{{ several!.saved.name }}</span
          >
          <span class="block text-meta leading-[1.3] text-ink-2">{{
            savedLine
          }}</span>
        </span>
      </div>
      <ul class="mt-3.5 flex flex-col gap-2.5" aria-label="Couldn’t export">
        <li
          v-for="f in failures"
          :key="f.piece.id"
          class="flex items-start gap-2.5 rounded-control bg-warn-soft px-3 py-2.5"
        >
          <Icon name="triangle-alert" :size="18" class="text-warn" />
          <span class="min-w-0">
            <span
              class="block text-control leading-[1.3] font-semibold text-warn"
              >{{ f.label }}</span
            >
            <span class="mt-0.5 block text-meta text-ink">{{ f.body }}</span>
          </span>
        </li>
      </ul>
    </template>

    <template #footer>
      <!-- phone: the note over one full-width action -->
      <div
        v-if="sheet && view === 'choose'"
        class="flex w-full flex-col gap-2.5 text-center"
      >
        <p class="text-meta text-ink-2">{{ note }}</p>
        <Button
          :label="failed.length ? 'Try again' : canShare ? 'Share…' : 'Download'"
          size="touch"
          :loading="!!busy"
          :disabled="!toMake.length"
          class="w-full"
          @press="start(canShare)"
        />
      </div>
      <Button
        v-else-if="sheet && view === 'ready'"
        label="Share…"
        size="touch"
        :loading="!!busy"
        class="w-full"
        @press="shareNow()"
      />
      <!-- phone: the short sheet's two actions side by side -->
      <div v-else-if="sheet" class="grid w-full grid-cols-2 gap-2.5">
        <template v-if="view === 'exporting'">
          <Button kind="ghost" size="touch" label="Stop" @press="stop" />
          <Button size="touch" label="Close" @press="open = false" />
        </template>
        <template v-else>
          <Button
            kind="ghost"
            size="touch"
            :label="again"
            class="[&>span]:truncate"
            @press="exportAgain"
          />
          <Button size="touch" label="Done" @press="done" />
        </template>
      </div>
      <!-- in a narrow window the actions take the row under the note -->
      <div v-else class="flex w-full flex-wrap items-center justify-end gap-2.5">
        <p class="min-w-0 flex-1 truncate text-meta max-[699px]:basis-full max-[699px]:empty:hidden text-ink-2">
          {{
            view === 'choose'
              ? note
              : view === 'ready'
                ? ''
                : view === 'exporting'
                ? several!.fileName
                : several!.saved
                  ? several!.saved.shared
                    ? ''
                    : 'In your downloads'
                  : 'Nothing was downloaded'
          }}
        </p>
        <template v-if="view === 'choose'">
          <Button
            kind="ghost"
            :size="touch ? 'touch' : 'md'"
            label="Cancel"
            @press="open = false"
          />
          <Button
            v-if="canShare && !touch"
            kind="ghost"
            label="Share…"
            :loading="busy === 'share'"
            :disabled="!toMake.length || busy === 'download'"
            @press="start(true)"
          />
          <Button
            :label="
              failed.length ? 'Try again' : touch && canShare ? 'Share…' : 'Download'
            "
            :size="touch ? 'touch' : 'md'"
            :loading="busy === (touch && canShare ? 'share' : 'download')"
            :disabled="!toMake.length || (!touch && busy === 'share')"
            @press="start(touch && canShare)"
          />
        </template>
        <template v-else-if="view === 'ready'">
          <Button
            kind="ghost"
            :size="touch ? 'touch' : 'md'"
            label="Download"
            :loading="busy === 'download'"
            :disabled="busy === 'share'"
            @press="shareNow(true)"
          />
          <Button
            label="Share…"
            :size="touch ? 'touch' : 'md'"
            :loading="busy === 'share'"
            :disabled="busy === 'download'"
            @press="shareNow()"
          />
        </template>
        <template v-else-if="view === 'exporting'">
          <Button kind="ghost" label="Stop" @press="stop" />
          <Button label="Close" @press="open = false" />
        </template>
        <template v-else>
          <Button
            kind="ghost"
            :label="again"
            class="max-w-[280px] [&>span]:truncate"
            @press="exportAgain"
          />
          <Button label="Done" @press="done" />
        </template>
      </div>
    </template>
  </component>
</template>
