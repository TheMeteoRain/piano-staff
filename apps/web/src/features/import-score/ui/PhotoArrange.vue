<script setup lang="ts">
// The photos and PDF pages in reading order before they are read. Each PDF
// is a group (its name, page count and Remove, then its pages), with the
// photos in their own group under it. A page with no music is left out,
// dimmed, with Include. Phone: a list card per group of rows (grip,
// thumbnail, name over the quality hint, retake for a photo, remove), then
// the add actions. Tablet and desktop: a row of cards per group and an Add
// photos tile; on touch screens a PDF's page cards leave out the remove
// button, which doesn't fit beside "Page 2 of 6" six to a row. The grip reorders within a group by dragging, or from the
// keyboard with the arrow keys; each move is announced.
import { computed, ref, useTemplateRef } from 'vue'
import { leftOut } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import {
  PASTE_KEY,
  pdfsOf,
  photoName,
  usePhotoImport,
  type PdfFile,
  type Photo,
} from '../model/photos'
import PhotoQuality from './PhotoQuality.vue'

defineProps<{ sheet: boolean }>()
const emit = defineEmits<{
  retake: [id: number]
  take: []
  choose: []
  pdf: []
}>()

const { photos, remove, removePdf, include, move } = usePhotoImport()
const items = useTemplateRef<HTMLElement[]>('items')
const announcement = ref('')
const dragging = ref<number>()

const hasPdf = computed(() => photos.value.some((p) => p.pdf))
// five photo cards to a row, at most 128px wide, and always that in a narrow
// window, which fits fewer; with a PDF on touch screens six page cards (104px in a portrait
// tablet's dialog)
const cardWidth = computed(() =>
  hasPdf.value
    ? 'w-32 pointer-coarse:w-[min(128px,calc((100%-60px)/6))]'
    : 'w-[min(128px,calc((100%-56px)/5))] @max-[640px]/dialog:w-32',
)
/** each PDF's pages, then the photos; one group when there is no PDF */
const groups = computed(() => {
  const pdfs = pdfsOf(photos.value)
  const own = photos.value.filter((p) => !p.pdf)
  return [
    ...pdfs.map((pdf) => ({
      pdf,
      label: `Pages of ${pdf.name}`,
      items: photos.value.filter((p) => p.pdf === pdf),
    })),
    ...(own.length || !pdfs.length
      ? [{ pdf: undefined as PdfFile | undefined, label: 'Photos', items: own }]
      : []),
  ]
})
const pages = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`

function moved(photo: Photo) {
  const group = photos.value.filter((p) => p.pdf === photo.pdf)
  announcement.value = `${photoName(photo)} moved to place ${group.indexOf(photo) + 1} of ${group.length}`
}

function onKey(photo: Photo, e: KeyboardEvent) {
  const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[
    e.key
  ]
  if (!step) return
  e.preventDefault()
  move(photo.id, photos.value.indexOf(photo) + step)
  moved(photo)
}

// dragging the grip: the photo takes the place whose centre is nearest,
// within its own group
function onDown(photo: Photo, e: PointerEvent) {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  dragging.value = photo.id
}
function onMove(photo: Photo, e: PointerEvent) {
  if (dragging.value !== photo.id || !items.value) return
  const distance = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return Math.hypot(
      e.clientX - (r.left + r.width / 2),
      e.clientY - (r.top + r.height / 2),
    )
  }
  const nearest = items.value.reduce((best, el) =>
    distance(el) < distance(best) ? el : best,
  )
  const at = photos.value.findIndex((p) => p.id === Number(nearest.dataset.id))
  if (at !== photos.value.indexOf(photo)) move(photo.id, at)
}
function onUp(photo: Photo) {
  if (dragging.value !== photo.id) return
  dragging.value = undefined
  moved(photo)
}

const gripProps = (photo: Photo) => ({
  'aria-label': `Move ${photoName(photo)}`,
  'aria-describedby': 'arrange-help',
  onKeydown: (e: KeyboardEvent) => onKey(photo, e),
  onPointerdown: (e: PointerEvent) => onDown(photo, e),
  onPointermove: (e: PointerEvent) => onMove(photo, e),
  onPointerup: () => onUp(photo),
  onPointercancel: () => onUp(photo),
})
</script>

<template>
  <div>
    <p
      id="arrange-help"
      :class="['text-ink-2', sheet ? 'text-meta' : 'text-control']"
    >
      <template v-if="hasPdf && sheet"
        >Pages without music are left out. Drag to reorder.</template
      >
      <template v-else-if="hasPdf"
        >In reading order. Pages without music are left out; drag to
        reorder.</template
      >
      <template v-else
        >In reading order. Drag to reorder<template v-if="!sheet"
          ><span class="pointer-coarse:hidden"
            >; add more, or paste a screenshot ({{ PASTE_KEY }})</span
          ><span class="hidden pointer-coarse:inline"> or add more</span></template
        >.</template
      >
    </p>

    <!-- phone: a list card per group -->
    <template v-if="sheet">
      <section
        v-for="group in groups"
        :key="group.label"
        :aria-label="hasPdf ? group.label : undefined"
        class="mt-2.5 rounded-card border border-hair bg-card"
      >
        <header
          v-if="hasPdf"
          class="flex min-h-12 items-center gap-2.5 border-b border-hair py-1 pr-1.5 pl-3"
        >
          <span
            class="grid size-7 shrink-0 place-items-center rounded-sm bg-accent-soft text-accent"
          >
            <Icon :name="group.pdf ? 'file' : 'image'" :size="16" />
          </span>
          <span class="min-w-0 flex-1 truncate text-body font-bold text-ink"
            >{{ group.pdf ? group.pdf.name : 'Photos'
            }}<span v-if="group.pdf" class="font-normal text-ink-2">
              · {{ pages(group.items.length) }}</span
            ></span
          >
          <button
            v-if="group.pdf"
            type="button"
            :aria-label="`Remove ${group.pdf.name}`"
            class="h-11 shrink-0 rounded-control px-2 text-body font-semibold text-ink-2 active:bg-accent-soft"
            @click="removePdf(group.pdf)"
          >
            Remove
          </button>
        </header>
        <ol :aria-label="group.label" class="divide-y divide-hair">
          <li
            v-for="photo in group.items"
            ref="items"
            :key="photo.id"
            :data-id="photo.id"
            :class="[
              'flex items-center gap-2 px-2 py-2.5',
              dragging === photo.id && 'bg-thumb',
            ]"
          >
            <button
              type="button"
              :class="[
                'grid h-11 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-control text-ink-2',
                leftOut(photo) && 'opacity-40',
              ]"
              v-bind="gripProps(photo)"
            >
              <Icon name="grip-vertical" :size="20" :stroke-width="1.8" />
            </button>
            <img
              :src="photo.url"
              alt=""
              :class="[
                'h-[66px] w-[52px] shrink-0 rounded-sm border border-hair',
                photo.pdf ? 'paper print-score bg-card object-contain' : 'bg-track object-cover',
                leftOut(photo) && 'opacity-40',
              ]"
            />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-body font-semibold text-ink">{{
                photoName(photo)
              }}</span>
              <PhotoQuality
                :check="photo.check"
                :left-out="leftOut(photo)"
                class="mt-1"
              />
            </span>
            <button
              v-if="leftOut(photo)"
              type="button"
              :aria-label="`Include ${photoName(photo)}`"
              class="h-11 shrink-0 rounded-control px-2 text-body font-semibold text-accent active:bg-accent-soft"
              @click="include(photo.id)"
            >
              Include
            </button>
            <template v-else>
              <button
                v-if="!photo.pdf"
                type="button"
                :aria-label="`Retake ${photoName(photo)}`"
                class="grid size-11 shrink-0 place-items-center rounded-control text-ink active:bg-accent-soft"
                @click="emit('retake', photo.id)"
              >
                <Icon name="rotate-ccw" :size="18" />
              </button>
              <button
                type="button"
                :aria-label="`Remove ${photoName(photo)}`"
                class="grid size-11 shrink-0 place-items-center rounded-control text-ink-2 active:bg-accent-soft"
                @click="remove(photo.id)"
              >
                <Icon name="x" :size="18" />
              </button>
            </template>
          </li>
        </ol>
      </section>
      <div class="mt-3 flex gap-4">
        <button
          type="button"
          class="flex h-11 items-center gap-1.5 rounded-control text-body font-semibold text-accent"
          @click="emit('take')"
        >
          <Icon name="camera" :size="18" />{{ hasPdf ? 'Take photos' : 'Take more' }}
        </button>
        <button
          v-if="!hasPdf"
          type="button"
          class="flex h-11 items-center gap-1.5 rounded-control text-body font-semibold text-accent"
          @click="emit('choose')"
        >
          <Icon name="image" :size="18" />Choose photos
        </button>
        <button
          v-else
          type="button"
          class="flex h-11 items-center gap-1.5 rounded-control text-body font-semibold text-accent"
          @click="emit('pdf')"
        >
          <Icon name="file" :size="18" />Add a PDF
        </button>
      </div>
    </template>

    <!-- tablet and desktop: a row of cards per group -->
    <template v-else>
      <section
        v-for="(group, g) in groups"
        :key="group.label"
        :aria-label="hasPdf ? group.label : undefined"
        :class="hasPdf ? 'mt-5' : 'mt-4'"
      >
        <header v-if="hasPdf" class="mb-3 flex items-center gap-2.5">
          <span
            class="grid size-7 shrink-0 place-items-center rounded-sm bg-accent-soft text-accent"
          >
            <Icon :name="group.pdf ? 'file' : 'image'" :size="16" />
          </span>
          <span class="min-w-0 flex-1 truncate text-body font-bold text-ink"
            >{{ group.pdf ? group.pdf.name : 'Photos'
            }}<span v-if="group.pdf" class="text-meta font-normal text-ink-2">
              · {{ pages(group.items.length) }}</span
            ></span
          >
          <button
            v-if="group.pdf"
            type="button"
            :aria-label="`Remove ${group.pdf.name}`"
            class="h-9 shrink-0 rounded-control px-2 text-control font-semibold text-ink-2 transition-colors duration-150 pointer-fine:hover:bg-accent-soft pointer-fine:hover:text-ink pointer-coarse:h-11"
            @click="removePdf(group.pdf)"
          >
            Remove
          </button>
        </header>
        <ol
          :aria-label="group.label"
          :class="['flex flex-wrap items-start gap-3.5', hasPdf && 'pointer-coarse:gap-3']"
        >
          <li
            v-for="photo in group.items"
            ref="items"
            :key="photo.id"
            :data-id="photo.id"
            :class="[cardWidth, dragging === photo.id && 'opacity-60']"
          >
            <img
              :src="photo.url"
              alt=""
              :class="[
                'aspect-4/5 w-full rounded-sm border border-hair',
                photo.pdf ? 'paper print-score bg-card object-contain' : 'bg-track object-cover',
                leftOut(photo) && 'opacity-40',
              ]"
            />
            <div class="mt-2 flex items-center gap-1">
              <button
                type="button"
                :class="[
                  'relative -ml-1 grid h-9 w-5 shrink-0 cursor-grab touch-none place-items-center rounded-control text-ink-2 pointer-coarse:h-11 pointer-coarse:after:absolute pointer-coarse:after:-inset-x-3 pointer-coarse:after:inset-y-0',
                  leftOut(photo) && 'opacity-40',
                ]"
                v-bind="gripProps(photo)"
              >
                <Icon name="grip-vertical" :size="16" :stroke-width="1.8" />
              </button>
              <span
                :class="[
                  'min-w-0 flex-1 truncate text-control font-semibold text-ink',
                  hasPdf && 'pointer-coarse:text-meta',
                ]"
                >{{
                photoName(photo)
              }}</span>
              <button
                type="button"
                :aria-label="`Remove ${photoName(photo)}`"
                :class="photo.pdf && 'pointer-coarse:hidden'"
                class="-mr-2 grid size-9 shrink-0 place-items-center rounded-control text-ink-2 transition-colors duration-150 pointer-fine:hover:bg-accent-soft pointer-fine:hover:text-ink pointer-coarse:size-11"
                @click="remove(photo.id)"
              >
                <Icon name="x" :size="16" />
              </button>
            </div>
            <!-- may run into the gap beside the card rather than wrap -->
            <PhotoQuality
              :check="photo.check"
              :left-out="leftOut(photo)"
              class="mt-2 whitespace-nowrap"
            />
            <button
              v-if="leftOut(photo)"
              type="button"
              :aria-label="`Include ${photoName(photo)}`"
              class="-ml-1 h-8 rounded-control px-1 text-control font-semibold text-accent transition-colors duration-150 pointer-fine:hover:bg-accent-soft pointer-coarse:h-11"
              @click="include(photo.id)"
            >
              Include
            </button>
          </li>
          <li v-if="g === groups.length - 1" :class="cardWidth">
            <button
              type="button"
              class="flex aspect-4/5 w-full flex-col items-center justify-center gap-1.5 rounded-control border-[1.5px] border-dashed border-hair-strong bg-thumb text-control font-semibold text-accent transition-colors duration-150 pointer-fine:hover:border-accent"
              @click="emit('choose')"
            >
              <Icon name="plus" :size="20" :stroke-width="2" />Add photos
              <span class="-mt-1.5 text-meta font-normal text-ink-2">or a PDF</span>
            </button>
          </li>
        </ol>
      </section>
    </template>

    <p class="sr-only" role="status">{{ announcement }}</p>
  </div>
</template>
