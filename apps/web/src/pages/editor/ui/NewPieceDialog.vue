<script setup lang="ts">
// The New piece dialog (DESIGN.md, Score editor › New piece; Penpot
// `Desktop / Editor · new piece`): 560px over the empty editor page. Title
// (required, focused), Composer, Key / Time / Tempo as native selects in one
// row, Staves, Starts with a pickup, then Cancel and Create. Closing it any
// other way is Cancel.
import { computed, reactive, ref, useTemplateRef, watch, nextTick } from 'vue'
import type { NewScore } from '@piano-staff/core/score-edit'
import { NEW_MEASURES } from '@piano-staff/core/score-edit'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Icon } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'
import { Switch } from '@/shared/ui/switch'

const emit = defineEmits<{ create: [score: NewScore]; cancel: [] }>()
const open = defineModel<boolean>('open', { required: true })

const MAJOR = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯']
const MINOR = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯']
const KEYS = [
  ...MAJOR.map((name, i) => ({ value: `${i - 7} major`, label: `${name} major` })),
  ...MINOR.map((name, i) => ({ value: `${i - 7} minor`, label: `${name} minor` })),
]
const TIMES = ['2/4', '3/4', '4/4', '2/2', '3/8', '6/8', '9/8', '12/8']
const TEMPOS = [40, 50, 60, 66, 72, 80, 90, 100, 108, 120, 132, 144, 160, 176]
const STAVES = [
  { value: '2', label: 'Piano · 2 staves' },
  { value: '1', label: 'One staff' },
]

const form = reactive({
  title: '',
  composer: '',
  key: '0 major',
  time: '4/4',
  tempo: 100,
  staves: '2',
  pickup: false,
})
const tried = ref(false)
const titleField = useTemplateRef('titleField')
const missing = computed(() => tried.value && !form.title.trim())

watch(
  open,
  async (now) => {
    if (!now) return
    await nextTick()
    titleField.value?.focus()
  },
  { immediate: true },
)

function create() {
  tried.value = true
  if (!form.title.trim()) return titleField.value?.focus()
  const [fifths, mode] = form.key.split(' ')
  const [beats, beatType] = form.time.split('/').map(Number)
  emit('create', {
    title: form.title.trim(),
    composer: form.composer.trim(),
    fifths: Number(fifths),
    mode: mode as NewScore['mode'],
    beats: beats!,
    beatType: beatType!,
    tempo: form.tempo,
    staves: form.staves === '1' ? 1 : 2,
    pickup: form.pickup,
  })
}

// closed by ×, Escape or the scrim: nothing is created
watch(open, (now) => {
  if (!now) emit('cancel')
})

const FIELD =
  'mt-1.5 block h-10 w-full rounded-control border border-hair-strong bg-card px-3 text-body font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:h-11'
const LABEL = 'block text-meta font-semibold text-ink'
</script>

<template>
  <Dialog v-model:open="open" title="New piece" :width="560">
    <form id="new-piece" class="flex flex-col gap-4" @submit.prevent="create">
      <label :class="LABEL">
        Title
        <input
          ref="titleField"
          v-model="form.title"
          placeholder="Type the title"
          aria-required="true"
          :aria-invalid="missing || undefined"
          :aria-describedby="missing ? 'new-piece-title-missing' : undefined"
          :class="[FIELD, missing && 'border-warn']"
        />
        <span
          v-if="missing"
          id="new-piece-title-missing"
          class="mt-1.5 block text-meta font-normal text-warn"
          >Type a title to create the piece</span
        >
      </label>
      <label :class="LABEL">
        Composer
        <input
          v-model="form.composer"
          placeholder="Composer (optional)"
          :class="FIELD"
        />
      </label>
      <div class="grid grid-cols-3 gap-3">
        <label :class="LABEL">
          Key
          <span class="relative block">
            <select v-model="form.key" :class="[FIELD, 'appearance-none pr-8']">
              <option v-for="k in KEYS" :key="k.value" :value="k.value">
                {{ k.label }}
              </option>
            </select>
            <Icon
              name="chevron-down"
              :size="16"
              class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-2"
            />
          </span>
        </label>
        <label :class="LABEL">
          Time
          <span class="relative block">
            <select v-model="form.time" :class="[FIELD, 'appearance-none pr-8']">
              <option v-for="t in TIMES" :key="t" :value="t">{{ t }}</option>
            </select>
            <Icon
              name="chevron-down"
              :size="16"
              class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-2"
            />
          </span>
        </label>
        <label :class="LABEL">
          Tempo
          <span class="relative block">
            <select
              v-model.number="form.tempo"
              :class="[FIELD, 'appearance-none pr-8']"
            >
              <option v-for="t in TEMPOS" :key="t" :value="t">♩ = {{ t }}</option>
            </select>
            <Icon
              name="chevron-down"
              :size="16"
              class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-2"
            />
          </span>
        </label>
      </div>
      <div>
        <p :class="LABEL" id="new-piece-staves">Staves</p>
        <SegmentedControl
          v-model="form.staves"
          :items="STAVES"
          aria-labelledby="new-piece-staves"
          class="mt-1.5"
        />
      </div>
      <label class="flex items-center justify-between gap-4">
        <span>
          <span class="block text-body font-semibold text-ink"
            >Starts with a pickup</span
          >
          <span class="block text-meta text-ink-2"
            >A short first measure before beat 1</span
          >
        </span>
        <Switch v-model="form.pickup" />
      </label>
      <p class="text-meta text-ink-2">
        Everything here can change later in the editor.
      </p>
    </form>
    <template #footer>
      <p class="me-auto text-meta text-ink-2">
        {{ NEW_MEASURES }} measures to start · more are added as you write
      </p>
      <Button kind="ghost" label="Cancel" @press="emit('cancel')" />
      <Button label="Create" @press="create" />
    </template>
  </Dialog>
</template>
