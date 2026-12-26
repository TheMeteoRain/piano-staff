<script setup lang="ts">
// The way into importing, first in the import dialog: the kinds of file it
// takes, and one button that finds any of them. With a
// mouse it is also a drop zone, with the paste shortcut under the button.
// Touch screens (`touch`) have no dropping or pasting; they get Take photos,
// the app's own camera. Without a photo reader (`photos` false) only
// MusicXML is offered. With `busy` (a reading is kept: one at a time) photos,
// PDFs, the camera and pasting are off and `busy` says why.
import { onMounted, ref, useTemplateRef } from 'vue'
import { Button } from '@/shared/ui/button'
import { Icon, type IconName } from '@/shared/ui/icon'
import { PASTE_KEY } from '../model/photos'

defineProps<{
  touch: boolean
  photos: boolean
  /** "Maestro is busy with Transcribing 4 photos. Finish or remove it first." */
  busy?: string
}>()
const emit = defineEmits<{
  choose: []
  take: []
  dropped: [files: File[]]
}>()

const root = useTemplateRef<HTMLElement>('root')
// before the dialog's own first focus, which then leaves it there
onMounted(() =>
  root.value?.querySelector<HTMLElement>('[data-choose]')?.focus(),
)

const over = ref(false)
function onDrop(e: DragEvent) {
  // the Library imports files dropped anywhere else on the window
  e.stopPropagation()
  e.preventDefault()
  over.value = false
  const files = [...(e.dataTransfer?.files ?? [])]
  if (files.length) emit('dropped', files)
}

const KINDS: { icon: IconName; name: string; help: string }[] = [
  {
    icon: 'file-text',
    name: 'MusicXML',
    help: '.mxl or .musicxml, exported from any notation app',
  },
  {
    icon: 'image',
    name: 'Photos',
    help: 'Photos or screenshots of printed music',
  },
  { icon: 'file', name: 'PDF', help: 'Printed music, page by page' },
]
</script>

<template>
  <div
    ref="root"
    :class="[
      '@container/entry rounded-card border-[1.5px] transition-colors duration-150',
      touch
        ? 'border-hair bg-card px-4 py-4'
        : 'border-dashed bg-thumb px-6 py-7',
      over ? 'border-accent' : !touch && 'border-hair-strong',
    ]"
    data-testid="import-entry"
    @dragover.prevent.stop="over = true"
    @dragleave="over = false"
    @drop="onDrop"
  >
    <ul
      aria-label="What you can import"
      :class="[
        'grid gap-4',
        photos && '@min-[540px]/entry:grid-cols-3 @min-[540px]/entry:gap-6',
      ]"
    >
      <li
        v-for="kind in photos ? KINDS : KINDS.slice(0, 1)"
        :key="kind.name"
        :class="[
          'flex items-center gap-3',
          photos &&
            '@min-[540px]/entry:flex-col @min-[540px]/entry:gap-2.5 @min-[540px]/entry:text-center',
          busy && kind.name !== 'MusicXML' && 'opacity-40',
        ]"
      >
        <span
          class="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
        >
          <Icon :name="kind.icon" :size="20" />
        </span>
        <span class="min-w-0">
          <span class="block text-title font-semibold text-ink">{{
            kind.name
          }}</span>
          <span class="mt-0.5 block text-meta text-pretty text-ink-2">{{
            kind.help
          }}</span>
        </span>
      </li>
    </ul>
    <div
      :class="[
        'mt-6 flex flex-col gap-2.5',
        touch
          ? '@min-[540px]/entry:flex-row @min-[540px]/entry:justify-center'
          : 'items-center',
      ]"
    >
      <Button
        label="Choose files"
        data-choose
        :size="touch ? 'touch' : undefined"
        @press="emit('choose')"
      />
      <Button
        v-if="touch && photos"
        kind="ghost"
        size="touch"
        icon="camera"
        label="Take photos"
        :disabled="!!busy"
        @press="emit('take')"
      />
      <p
        v-if="!touch && !busy"
        class="flex flex-wrap items-center justify-center gap-1.5 text-meta text-ink-2"
      >
        or drop them here<template v-if="photos"
          >, or paste a screenshot
          <kbd
            class="grid h-5 place-items-center rounded-xs border border-hair-strong bg-card px-1 font-sans text-tab font-semibold text-ink-2"
            >{{ PASTE_KEY }}</kbd
          ></template
        >
      </p>
    </div>
    <p
      v-if="busy && photos"
      class="mt-3 text-center text-meta text-ink-2"
      data-testid="busy"
    >
      {{ busy }}
    </p>
  </div>
</template>
