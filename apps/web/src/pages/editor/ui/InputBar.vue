<script setup lang="ts">
// The input bar (DESIGN.md, Score editor): first Write notes (N), which
// turns clicking notes in on and off ("Writing notes" in the accent while
// on), then note lengths 32nd to whole with
// their keys (2–7), then dot, rest and tie, then flat, natural and sharp,
// then Voice 1 | 2, and at the trailing end what the slot holds (the find
// box and Palettes). The chosen length (and the dot, when on) takes the
// indigo wash; each button does what its key does.
//
// Portrait tablet (Tablet and phone): the same in two 52px rows, row 1
// writing (to sharp), row 2 Voice and the slot, its find box filling the
// row. Narrow (`phone`): one row of Write notes as a pencil icon, the length button
// (Note length, a popover or on a phone a sheet: the six lengths as tiles, dot, rest, tie and
// Voice), the accidental button (a menu of flat, natural and sharp), dot,
// then the slot's icons. Buttons are 44px on touch.
import { computed, ref } from 'vue'
import {
  DrawerTitle,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import type { NoteType } from '@piano-staff/core/score-edit'
import { useOnPhone } from '@/shared/lib/on-phone'
import { PopoverSheet } from '@/shared/ui/bottom-sheet'
import { SegmentedControl } from '@/shared/ui/segmented'
import { Icon } from '@/shared/ui/icon'
import { MusicGlyph, type MusicSymbol } from '@/shared/ui/music-glyph'

export type InputAction =
  | { kind: 'length'; type: NoteType }
  | { kind: 'dot' }
  | { kind: 'rest' }
  | { kind: 'tie' }
  | { kind: 'accidental'; alter: -1 | 0 | 1 }

const props = defineProps<{
  /** the chosen length */
  length: string
  dotted: boolean
  layout: 'desktop' | 'tablet' | 'phone'
}>()
const emit = defineEmits<{ act: [action: InputAction] }>()
const voice = defineModel<1 | 2>('voice', { required: true })
/** note input: a click on the staff writes */
const writing = defineModel<boolean>('writing', { required: true })
const onPhone = useOnPhone()
/** narrow: Note length is open */
const lengthsOpen = ref(false)

const LENGTHS = [
  { type: '32nd', key: '2', name: '32nd note' },
  { type: '16th', key: '3', name: '16th note' },
  { type: 'eighth', key: '4', name: 'Eighth note' },
  { type: 'quarter', key: '5', name: 'Quarter note' },
  { type: 'half', key: '6', name: 'Half note' },
  { type: 'whole', key: '7', name: 'Whole note' },
] as const
const MARKS: {
  symbol: MusicSymbol
  key: string
  name: string
  action: InputAction
}[] = [
  { symbol: 'dot', key: '.', name: 'Dot', action: { kind: 'dot' } },
  { symbol: 'rest', key: '0', name: 'Rest', action: { kind: 'rest' } },
  { symbol: 'tie', key: 'T', name: 'Tie', action: { kind: 'tie' } },
]
const ACCIDENTALS: {
  symbol: MusicSymbol
  key: string
  name: string
  action: InputAction
}[] = [
  { symbol: 'flat', key: '-', name: 'Flat', action: { kind: 'accidental', alter: -1 } },
  { symbol: 'natural', key: '=', name: 'Natural', action: { kind: 'accidental', alter: 0 } },
  { symbol: 'sharp', key: '+', name: 'Sharp', action: { kind: 'accidental', alter: 1 } },
]
const VOICES = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
]
const voiceModel = computed({
  get: () => String(voice.value),
  set: (v: string) => (voice.value = v === '2' ? 2 : 1),
})
const chosen = computed(() => LENGTHS.find((l) => l.type === props.length) ?? LENGTHS[3])
const ICON_BUTTON =
  'grid size-11 shrink-0 place-items-center rounded-control text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const MENU_ITEM =
  'flex h-11 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-control font-medium text-ink outline-none data-highlighted:bg-accent-soft'

function pickLength(type: NoteType) {
  emit('act', { kind: 'length', type })
  lengthsOpen.value = false
}
</script>

<template>
  <!-- phone: one row, nothing scrolls sideways -->
  <div
    v-if="layout === 'phone'"
    class="flex h-14 items-center gap-0.5 rounded-card border border-hair bg-card px-1.5 shadow-raised"
    role="toolbar"
    aria-label="Note input"
  >
    <button
      type="button"
      :aria-pressed="writing"
      :aria-label="writing ? 'Writing notes' : 'Write notes'"
      :class="[
        ICON_BUTTON,
        'border',
        writing ? 'border-accent bg-accent-soft text-accent' : 'border-hair',
      ]"
      data-testid="write-notes"
      @click="writing = !writing"
    >
      <Icon name="pencil" :size="18" />
    </button>
    <span class="mx-1 h-6 w-px shrink-0 bg-hair" aria-hidden="true" />
    <PopoverSheet v-model:open="lengthsOpen" title="Note length" :heading="false">
      <template #trigger>
        <button
          type="button"
          :aria-label="`Note length: ${chosen.name}`"
          :class="[
            'relative flex h-11 shrink-0 items-center gap-1 rounded-control ps-2 pe-1 text-ink',
            lengthsOpen && 'bg-accent-soft text-accent',
          ]"
          data-testid="length-button"
        >
          <MusicGlyph :symbol="chosen.type" />
          <span class="self-end pb-2 text-[10px] leading-none font-semibold text-ink-2">{{
            chosen.key
          }}</span>
          <Icon name="chevron-down" :size="14" class="text-ink-2" />
        </button>
      </template>
      <div v-if="onPhone" class="flex h-11 items-center justify-between">
        <DrawerTitle class="text-headline">Note length</DrawerTitle>
        <button
          type="button"
          aria-label="Close"
          class="-me-2.5 grid size-11 place-items-center rounded-control text-ink"
          @click="lengthsOpen = false"
        >
          <Icon name="x" :size="20" />
        </button>
      </div>
      <h2 v-else class="text-control font-bold">Note length</h2>
      <div class="mt-2 grid grid-cols-3 gap-2" data-testid="length-tiles">
        <button
          v-for="l in LENGTHS"
          :key="l.type"
          type="button"
          :aria-pressed="length === l.type"
          :class="[
            'flex h-16 flex-col items-center justify-center rounded-control border',
            length === l.type
              ? 'border-accent bg-accent-soft text-accent'
              : 'border-hair bg-thumb text-ink',
          ]"
          :data-testid="`length-${l.type}`"
          @click="pickLength(l.type)"
        >
          <span class="flex items-end gap-0.5">
            <MusicGlyph :symbol="l.type" />
            <span class="pb-1 text-[10px] leading-none font-semibold opacity-70">{{ l.key }}</span>
          </span>
          <span class="text-label font-medium">{{ l.name }}</span>
        </button>
      </div>
      <div class="mt-3 grid grid-cols-3 gap-2">
        <button
          v-for="m in MARKS"
          :key="m.symbol"
          type="button"
          :aria-pressed="m.symbol === 'dot' ? dotted : undefined"
          :class="[
            'flex h-11 items-center justify-center gap-2 rounded-control border text-control font-semibold',
            m.symbol === 'dot' && dotted
              ? 'border-accent bg-accent-soft text-accent'
              : 'border-hair text-ink',
          ]"
          @click="emit('act', m.action)"
        >
          <MusicGlyph :symbol="m.symbol" />
          {{ m.name }}
        </button>
      </div>
      <div class="mt-4 flex items-center justify-between">
        <span class="text-control font-semibold text-ink">Voice</span>
        <SegmentedControl
          v-model="voiceModel"
          :items="VOICES"
          aria-label="Voice"
          class="[&>*]:w-11"
          data-testid="voice"
        />
      </div>
    </PopoverSheet>
    <DropdownMenuRoot :modal="false">
      <DropdownMenuTrigger
        aria-label="Accidental"
        class="flex h-11 min-w-11 shrink-0 items-center gap-1 rounded-control ps-2.5 pe-1 text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=open]:bg-accent-soft data-[state=open]:text-accent"
        data-testid="accidental-button"
      >
        <MusicGlyph symbol="sharp" />
        <Icon name="chevron-down" :size="14" class="text-ink-2" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          align="start"
          :side-offset="8"
          class="z-50 flex w-[180px] flex-col rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
        >
          <DropdownMenuItem
            v-for="a in ACCIDENTALS"
            :key="a.symbol"
            :class="MENU_ITEM"
            @select="emit('act', a.action)"
          >
            <span class="grid w-6 place-items-center"><MusicGlyph :symbol="a.symbol" /></span>
            {{ a.name }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
    <button
      type="button"
      aria-label="Dot"
      :aria-pressed="dotted"
      :class="[ICON_BUTTON, dotted && 'bg-accent-soft text-accent']"
      @click="emit('act', { kind: 'dot' })"
    >
      <MusicGlyph symbol="dot" />
    </button>
    <span class="min-w-0 flex-1" aria-hidden="true" />
    <slot />
  </div>

  <!-- desktop: one row; portrait tablet: two rows -->
  <div
    v-else
    :class="[
      'flex items-center gap-0.5 rounded-card border border-hair bg-card px-1.5 shadow-raised',
      layout === 'tablet'
        ? 'flex-wrap gap-y-1 py-1'
        : 'h-[52px] overflow-x-auto [scrollbar-width:none]',
    ]"
    role="toolbar"
    aria-label="Note input"
  >
    <button
      type="button"
      :aria-pressed="writing"
      :class="[
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control border px-2.5 text-control font-semibold transition-colors duration-150 pointer-coarse:h-11',
        writing
          ? 'border-accent bg-accent-soft text-accent'
          : 'border-hair text-ink pointer-fine:hover:bg-card-hover',
      ]"
      data-testid="write-notes"
      @click="writing = !writing"
    >
      <Icon name="pencil" :size="16" />
      {{ writing ? 'Writing notes' : 'Write notes' }}
      <kbd
        class="inline-flex h-5 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold text-ink-2 pointer-coarse:hidden"
        >N</kbd
      >
    </button>
    <span class="mx-1 h-6 w-px shrink-0 bg-hair" aria-hidden="true" />
    <button
      v-for="l in LENGTHS"
      :key="l.type"
      type="button"
      :aria-label="`${l.name} · ${l.key}`"
      :title="`${l.name} · ${l.key}`"
      :aria-pressed="length === l.type"
      :class="[
        'input-key',
        layout === 'tablet' && 'size-11!',
        length === l.type
          ? 'bg-accent-soft text-accent'
          : 'text-ink pointer-fine:hover:bg-card-hover',
      ]"
      :data-testid="`length-${l.type}`"
      @click="emit('act', { kind: 'length', type: l.type })"
    >
      <MusicGlyph :symbol="l.type" />
      <span
        :class="[
          'input-key-hint',
          length === l.type ? 'text-accent' : 'text-ink-2',
        ]"
        >{{ l.key }}</span
      >
    </button>
    <span class="mx-1 h-6 w-px shrink-0 bg-hair" aria-hidden="true" />
    <button
      v-for="m in MARKS"
      :key="m.symbol"
      type="button"
      :aria-label="`${m.name} · ${m.key}`"
      :title="`${m.name} · ${m.key}`"
      :aria-pressed="m.symbol === 'dot' ? dotted : undefined"
      :class="[
        'input-key',
        layout === 'tablet' && 'size-11!',
        m.symbol === 'dot' && dotted
          ? 'bg-accent-soft text-accent'
          : 'text-ink pointer-fine:hover:bg-card-hover',
      ]"
      @click="emit('act', m.action)"
    >
      <MusicGlyph :symbol="m.symbol" />
      <span
        :class="[
          'input-key-hint',
          m.symbol === 'dot' && dotted ? 'text-accent' : 'text-ink-2',
        ]"
        >{{ m.key }}</span
      >
    </button>
    <span class="mx-1 h-6 w-px shrink-0 bg-hair" aria-hidden="true" />
    <button
      v-for="a in ACCIDENTALS"
      :key="a.symbol"
      type="button"
      :aria-label="`${a.name} · ${a.key}`"
      :title="`${a.name} · ${a.key}`"
      :class="[
        'input-key text-ink pointer-fine:hover:bg-card-hover',
        layout === 'tablet' && 'size-11!',
      ]"
      @click="emit('act', a.action)"
    >
      <MusicGlyph :symbol="a.symbol" />
      <span class="input-key-hint text-ink-2">{{ a.key }}</span>
    </button>
    <!-- portrait tablet: the hairline between the rows, then row 2 -->
    <span
      v-if="layout === 'tablet'"
      class="-mx-1.5 h-px basis-[calc(100%+12px)] bg-hair"
      aria-hidden="true"
    />
    <span
      v-else
      class="mx-1 h-6 w-px shrink-0 bg-hair"
      aria-hidden="true"
    />
    <span class="ms-1 me-2 text-meta font-medium text-ink-2" aria-hidden="true"
      >Voice</span
    >
    <SegmentedControl
      v-model="voiceModel"
      :items="VOICES"
      aria-label="Voice"
      class="[&>*]:w-[30px] pointer-coarse:[&>*]:w-11"
      data-testid="voice"
    />
    <span
      :class="layout === 'tablet' ? 'w-2 shrink-0' : 'min-w-2 flex-1'"
      aria-hidden="true"
    />
    <slot />
  </div>
</template>

<style scoped>
.input-key {
  position: relative;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: var(--radius-control);
  transition: background-color 150ms;
}
@media (pointer: coarse) {
  .input-key {
    width: 44px;
    height: 44px;
  }
}
.input-key-hint {
  position: absolute;
  right: 4px;
  bottom: 3px;
  font-size: 10px;
  line-height: 1;
  font-weight: 600;
}
</style>
