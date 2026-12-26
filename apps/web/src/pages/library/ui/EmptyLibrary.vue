<script setup lang="ts">
// The library before the first piece: the ways to bring one in, a card each
// (DESIGN.md, Every way in). The cards only say what is possible; the
// header's New piece button does all of it, now as later. Phone: rows; from
// the rail up three cards, then two wide ones.
import { PASTE_KEY } from '@/features/import-score'
import { Icon, type IconName } from '@/shared/ui/icon'

const props = defineProps<{
  /** photos and PDFs can be read here */
  photos: boolean
}>()

interface Way {
  icon: IconName
  name: string
  line: string
  /** a wide card, its icon beside the text at every width */
  wide?: boolean
  /** not an import: a neutral icon tile */
  plain?: boolean
  /** needs a photo reader */
  photos?: boolean
  /** only with a keyboard: its shortcut */
  key?: string
}
const ALL_WAYS: Way[] = [
  {
    icon: 'file-text',
    name: 'MusicXML or .mxl file',
    line: 'From any notation app: look for Export, then MusicXML.',
  },
  {
    icon: 'image',
    name: 'Photos of printed music',
    line: 'Take or choose photos; Maestro transcribes them.',
    photos: true,
  },
  {
    icon: 'file',
    name: 'A PDF',
    line: 'Printed music, page by page.',
    photos: true,
  },
  {
    icon: 'clipboard',
    name: 'Paste a screenshot',
    line: 'Copy a picture of the music, then paste it here.',
    wide: true,
    photos: true,
    key: PASTE_KEY,
  },
  {
    icon: 'pencil',
    name: 'Write a new score',
    line: 'Start from an empty page in the editor.',
    wide: true,
    plain: true,
  },
]
const WAYS = ALL_WAYS.filter((way) => props.photos || !way.photos)
</script>

<template>
  <section aria-labelledby="first-import-title">
    <h2
      id="first-import-title"
      class="text-section"
    >
      Start building your library
    </h2>
    <ul
      aria-labelledby="first-import-title"
      class="mt-3 grid gap-2.5 @rail/shell:grid-cols-6 @rail/shell:gap-4"
    >
      <li
        v-for="way in WAYS"
        :key="way.name"
        :class="[
          'flex items-center gap-3 rounded-card border border-hair bg-card px-3.5 py-3 shadow-rest @rail/shell:p-[18px]',
          way.key && 'pointer-coarse:hidden',
          way.wide || !photos
            ? '@rail/shell:col-span-3 @rail/shell:gap-3.5'
            : '@rail/shell:col-span-2 @rail/shell:flex-col @rail/shell:items-start @rail/shell:gap-3.5',
          way.wide && photos && 'pointer-coarse:@rail/shell:col-span-6',
        ]"
      >
        <span
          :class="[
            'grid size-10 shrink-0 place-items-center rounded-control',
            way.plain ? 'bg-thumb text-ink-2' : 'bg-accent-soft text-accent',
          ]"
        >
          <Icon :name="way.icon" :size="20" />
        </span>
        <div class="min-w-0 flex-1">
          <h3 class="text-title font-bold text-ink">{{ way.name }}</h3>
          <p class="mt-0.5 text-meta text-ink-2">{{ way.line }}</p>
        </div>
        <kbd
          v-if="way.key"
          class="grid h-7 shrink-0 place-items-center rounded-xs border border-hair-strong bg-thumb px-2 font-sans text-label text-ink-2"
          >{{ way.key }}</kbd
        >
      </li>
    </ul>
  </section>
</template>
