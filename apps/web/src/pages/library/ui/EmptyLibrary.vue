<script setup lang="ts">
// The library before the first import: every way to bring in a piece
// (DESIGN.md, Every way in). Tablet and desktop: three tiles (a MusicXML
// file, photos, a PDF), then two wide rows (paste a screenshot, write a new
// piece), side by side on desktop. Phone: the same ways as option rows.
// Files dropped anywhere on the page are imported by the Library itself.
import { PASTE_KEY } from '@/features/import-score'
import { Button } from '@/shared/ui/button'
import { Icon, type IconName } from '@/shared/ui/icon'

const props = defineProps<{
  /** photos and PDFs can be read here */
  photos: boolean
}>()
const emit = defineEmits<{ file: []; photos: []; pdf: []; new: [] }>()

interface Way {
  icon: IconName
  name: string
  line: string
  action: string
  run: () => void
}
const ALL_TILES: Way[] = [
  {
    icon: 'file',
    name: 'MusicXML or .mxl file',
    line: 'From any notation app: look for Export, then MusicXML.',
    action: 'Choose file',
    run: () => emit('file'),
  },
  {
    icon: 'image',
    name: 'Photos of printed music',
    line: 'Take or choose photos; Maestro transcribes them.',
    action: 'Choose photos',
    run: () => emit('photos'),
  },
  {
    icon: 'file-text',
    name: 'A PDF',
    line: 'Printed music, page by page.',
    action: 'Choose a PDF',
    run: () => emit('pdf'),
  },
]
const TILES = props.photos ? ALL_TILES : ALL_TILES.slice(0, 1)
const NEW_PIECE: Way = {
  icon: 'pencil',
  name: 'Write a new piece',
  line: 'Start from an empty page in the editor.',
  action: 'New piece',
  run: () => emit('new'),
}
const PASTE = {
  name: 'Paste a screenshot',
  line: 'Copy a picture of the music, then paste it here.',
}
</script>

<template>
  <section aria-labelledby="first-import-title">
    <h2
      id="first-import-title"
      class="text-[22px] leading-[1.2] font-bold tracking-[-0.02em]"
    >
      Import a piece you’re learning
    </h2>
    <p class="mt-3 text-body text-ink-2">
      It stays on this device.
      <span class="pointer-coarse:hidden"
        >Drop files anywhere on this page, or choose one way in.</span
      ><span class="hidden pointer-coarse:inline">Choose one way in.</span>
    </p>

    <!-- phone: the ways as option rows -->
    <ul class="mt-5 flex flex-col gap-2.5 @rail/shell:hidden">
      <template v-for="way in [...TILES, NEW_PIECE]" :key="way.name">
        <li>
          <button
            type="button"
            class="flex min-h-16 w-full items-center gap-3 rounded-card border border-hair bg-card px-3.5 py-2.5 text-left shadow-rest transition-colors duration-150 active:bg-thumb"
            @click="way.run"
          >
            <span
              :class="[
                'grid size-10 shrink-0 place-items-center rounded-control',
                way === NEW_PIECE
                  ? 'bg-thumb text-ink-2'
                  : 'bg-accent-soft text-accent',
              ]"
            >
              <Icon :name="way.icon" :size="18" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-title leading-5 font-semibold text-ink">{{
                way.name
              }}</span>
              <span class="mt-0.5 block text-meta text-ink-2">{{
                way.line
              }}</span>
            </span>
            <Icon name="chevron-right" :size="16" class="text-ink-2" />
          </button>
        </li>
        <li
          v-if="photos && way === TILES[2]"
          class="flex min-h-16 items-center gap-3 rounded-card border border-hair bg-card px-3.5 py-2.5 shadow-rest pointer-coarse:hidden"
        >
          <span
            class="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
          >
            <Icon name="clipboard" :size="18" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-title leading-5 font-semibold text-ink">{{
              PASTE.name
            }}</span>
            <span class="mt-0.5 block text-meta text-ink-2">{{
              PASTE.line
            }}</span>
          </span>
          <kbd
            class="grid h-6 place-items-center rounded-xs border border-hair-strong bg-thumb px-1.5 font-sans text-label text-ink-2"
            >{{ PASTE_KEY }}</kbd
          >
        </li>
      </template>
    </ul>

    <!-- tablet and desktop: three tiles, then two wide rows -->
    <div class="mt-5 hidden @rail/shell:block">
      <ul class="grid gap-4" :class="photos && 'grid-cols-3'">
        <li
          v-for="way in TILES"
          :key="way.name"
          class="flex flex-col items-start rounded-card border border-hair bg-card p-[18px] shadow-rest"
        >
          <span
            class="grid size-10 place-items-center rounded-control bg-accent-soft text-accent"
          >
            <Icon :name="way.icon" :size="20" />
          </span>
          <h3 class="mt-3.5 text-title font-bold text-ink">{{ way.name }}</h3>
          <p class="mt-1 mb-4 text-meta text-ink-2">{{ way.line }}</p>
          <Button
            kind="ghost"
            size="touch"
            :label="way.action"
            class="mt-auto @sidebar/shell:h-10"
            @press="way.run"
          />
        </li>
      </ul>
      <ul class="mt-4 grid gap-4" :class="photos && '@sidebar/shell:grid-cols-2'">
        <li
          v-if="photos"
          class="flex min-h-[74px] items-center gap-3.5 rounded-card border border-hair bg-card px-[18px] py-3.5 shadow-rest @sidebar/shell:min-h-[70px] pointer-coarse:hidden"
        >
          <span
            class="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
          >
            <Icon name="clipboard" :size="20" />
          </span>
          <span class="min-w-0 flex-1">
            <h3 class="text-title font-bold text-ink">{{ PASTE.name }}</h3>
            <p class="mt-0.5 text-meta text-ink-2">{{ PASTE.line }}</p>
          </span>
          <kbd
            class="grid h-7 place-items-center rounded-xs border border-hair-strong bg-thumb px-2 font-sans text-label text-ink-2"
            >{{ PASTE_KEY }}</kbd
          >
        </li>
        <li
          class="flex min-h-[74px] items-center gap-3.5 rounded-card border border-hair bg-card px-[18px] py-3.5 shadow-rest @sidebar/shell:min-h-[70px]"
        >
          <span
            class="grid size-10 shrink-0 place-items-center rounded-control bg-thumb text-ink-2"
          >
            <Icon :name="NEW_PIECE.icon" :size="20" />
          </span>
          <span class="min-w-0 flex-1">
            <h3 class="text-title font-bold text-ink">{{ NEW_PIECE.name }}</h3>
            <p class="mt-0.5 text-meta text-ink-2">{{ NEW_PIECE.line }}</p>
          </span>
          <Button
            kind="ghost"
            size="touch"
            :label="NEW_PIECE.action"
            :aria-label="NEW_PIECE.name"
            class="@sidebar/shell:h-10"
            @press="NEW_PIECE.run"
          />
        </li>
      </ul>
    </div>
  </section>
</template>
