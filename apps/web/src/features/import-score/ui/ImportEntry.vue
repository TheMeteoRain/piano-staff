<script setup lang="ts">
// What to import. Touch screens (`sheet`: the phone's sheet and the tablet's
// dialog): four option rows (MusicXML file, a PDF, take photos, choose
// photos); a PDF has its own row because the photo picker can't show PDFs.
// With a mouse: two drop zones side by side (stacked in a narrow window), the second taking photos,
// screenshots and PDFs, and the screenshot paste shortcut under them.
// Without a photo reader only the MusicXML choice is offered. With
// `focusPhotos` (the heads-up's Show me) the photos option takes focus.
// With `busy` (a reading is kept: one at a time) the photo, PDF and paste
// options are disabled at 40% and `busy` says why under them. Developer
// tools add the sample scores under the photo options (SampleScores).
import { onMounted, ref, useTemplateRef } from 'vue'
import { Button } from '@/shared/ui/button'
import { Icon, type IconName } from '@/shared/ui/icon'
import { sampleScores } from 'virtual:sample-scores'
import { PASTE_KEY } from '../model/photos'
import SampleScores from './SampleScores.vue'

const props = defineProps<{
  sheet: boolean
  photos: boolean
  focusPhotos?: boolean
  /** "Maestro is busy with Transcribing 4 photos. Finish or remove it first." */
  busy?: string
}>()
const emit = defineEmits<{
  musicxml: []
  'musicxml-file': [file: File]
  pdf: []
  take: []
  choose: []
  dropped: [files: File[]]
  samples: [files: File[]]
}>()

const root = useTemplateRef<HTMLElement>('root')
// before the dialog's own first focus, which then leaves it there
onMounted(() => {
  if (props.focusPhotos && props.photos && !props.busy)
    root.value?.querySelector<HTMLElement>('[data-photos-option]')?.focus()
})

const over = ref<'file' | 'photos'>()
function onDrop(zone: 'file' | 'photos', e: DragEvent) {
  // the Library imports files dropped anywhere else on the window
  e.stopPropagation()
  e.preventDefault()
  over.value = undefined
  const files = [...(e.dataTransfer?.files ?? [])]
  if (zone === 'file' && files[0]) emit('musicxml-file', files[0])
  if (zone === 'photos' && files.length && !props.busy) emit('dropped', files)
}

const OPTIONS: {
  icon: IconName
  label: string
  help: string
  run: () => void
}[] = [
  {
    icon: 'file-text',
    label: 'Choose a MusicXML file',
    help: '.mxl, .musicxml or .xml',
    run: () => emit('musicxml'),
  },
  {
    icon: 'file',
    label: 'Choose a PDF',
    help: 'Printed music, from Files',
    run: () => emit('pdf'),
  },
  {
    icon: 'camera',
    label: 'Take photos',
    help: 'Printed music, whole lines per photo',
    run: () => emit('take'),
  },
  {
    icon: 'image',
    label: 'Choose photos',
    help: 'From your photo library',
    run: () => emit('choose'),
  },
]
</script>

<template>
  <ul v-if="sheet" ref="root" class="flex flex-col gap-2.5">
    <li v-for="option in photos ? OPTIONS : OPTIONS.slice(0, 1)" :key="option.label">
      <button
        type="button"
        :data-photos-option="option.label === 'Choose photos' || undefined"
        :disabled="!!busy && option.icon !== 'file-text'"
        class="flex min-h-16 w-full items-center gap-3 rounded-card border border-hair bg-card px-3.5 py-2.5 text-left transition-colors duration-150 active:bg-thumb disabled:opacity-40"
        @click="option.run"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
        >
          <Icon :name="option.icon" :size="18" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-title leading-5 font-semibold text-ink">{{
            option.label
          }}</span>
          <span class="mt-0.5 block text-meta text-ink-2">{{ option.help }}</span>
        </span>
        <Icon name="chevron-right" :size="16" class="text-ink-2" />
      </button>
    </li>
    <li v-if="busy && photos" class="text-meta text-ink-2" data-testid="busy">{{ busy }}</li>
    <li v-if="photos && sampleScores.length">
      <SampleScores sheet :disabled="!!busy" @chosen="emit('samples', $event)" />
    </li>
  </ul>

  <div v-else ref="root">
    <div :class="['grid gap-3.5', photos && '@min-[540px]/dialog:grid-cols-2']">
      <section
        v-for="zone in photos ? (['file', 'photos'] as const) : (['file'] as const)"
        :key="zone"
        :aria-labelledby="`import-zone-${zone}`"
        :class="[
          'flex min-h-[200px] flex-col @min-[540px]/dialog:min-h-[250px] items-center justify-center gap-2 rounded-card border-[1.5px] border-dashed bg-thumb px-6 py-8 text-center transition-colors duration-150',
          over === zone ? 'border-accent' : 'border-hair-strong',
          busy && zone === 'photos' && 'opacity-40',
        ]"
        @dragover.prevent.stop="over = zone"
        @dragleave="over = undefined"
        @drop="onDrop(zone, $event)"
      >
        <span
          class="mb-1 grid size-11 place-items-center rounded-control bg-accent-soft text-accent"
        >
          <Icon :name="zone === 'file' ? 'file-text' : 'image'" :size="22" />
        </span>
        <h3 :id="`import-zone-${zone}`" class="text-title font-bold text-ink">
          {{ zone === 'file' ? 'MusicXML file' : 'Photos of printed music' }}
        </h3>
        <p class="text-control font-normal text-ink-2">
          {{ zone === 'file' ? 'Drop a .mxl or .musicxml file' : 'Drop photos, screenshots or a PDF' }}
        </p>
        <Button
          kind="ghost"
          :label="zone === 'file' ? 'Choose file' : 'Choose files'"
          :data-photos-option="zone === 'photos' || undefined"
          :disabled="!!busy && zone === 'photos'"
          class="mt-1.5"
          @press="zone === 'file' ? emit('musicxml') : emit('choose')"
        />
      </section>
    </div>
    <p v-if="busy && photos" class="mt-3 text-right text-meta text-ink-2" data-testid="busy">
      {{ busy }}
    </p>
    <p
      v-else-if="photos"
      class="mt-3 flex items-center justify-end gap-1.5 text-meta text-ink-2"
    >
      <Icon name="clipboard" :size="14" />or paste a screenshot
      <kbd
        class="grid h-5 place-items-center rounded-xs border border-hair-strong bg-thumb px-1 font-sans text-tab font-semibold text-ink-2"
        >{{ PASTE_KEY }}</kbd
      >
    </p>
    <SampleScores
      v-if="photos && sampleScores.length"
      :sheet="false"
      :disabled="!!busy"
      class="mt-3.5"
      @chosen="emit('samples', $event)"
    />
  </div>
</template>
