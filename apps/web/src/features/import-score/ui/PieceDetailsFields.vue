<script setup lang="ts">
// The score's details while Maestro transcribes (FEATURES.md › Maestro at
// work › Score details): Title (focused when it can be typed in), Composer,
// then Key, Time and Tempo in a row. Every field waits for Maestro, then is
// editable: waiting, it can't be typed in and a 140×10 track bar pulses in
// it over "Waiting for Maestro…" in the accent; found, it holds the value
// with where it was read ("From photo 1", the title adding "· check the
// spelling", "From line 1"); not found, it is empty with its placeholder
// over "Not found in the photos". What the learner types is never
// overwritten: a different reading is offered with Use it.
import { computed, onMounted, useId, useTemplateRef } from 'vue'
import {
  detailView,
  readFrom,
  type DetailField,
  type DetailValues,
  type ReadDetails,
  type ReadSource,
} from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{
  read: ReadDetails
  source: ReadSource
  sheet: boolean
  /** Maestro is still transcribing: a detail it hasn't tried yet waits */
  reading: boolean
}>()
const typed = defineModel<DetailValues>({ required: true })

const id = useId()

const FIELDS: { field: DetailField; label: string; placeholder: string }[] = [
  { field: 'title', label: 'Title', placeholder: 'Type the title' },
  { field: 'composer', label: 'Composer', placeholder: 'Composer (optional)' },
  { field: 'key', label: 'Key', placeholder: 'Type the key' },
  { field: 'time', label: 'Time', placeholder: 'Type the time' },
  { field: 'tempo', label: 'Tempo', placeholder: 'Type the tempo' },
]
const fields = computed(() =>
  FIELDS.map((f) => ({ ...f, v: detailView(typed.value[f.field], props.read[f.field], props.reading) })),
)
const missing = computed(() => `Not found in the ${props.source.photos ? 'photos' : 'PDF'}`)

// the title takes the focus when the tab opens, if it can be typed in
const inputs = useTemplateRef<HTMLInputElement[]>('inputs')
onMounted(() => {
  if (fields.value[0]!.v.state !== 'reading') inputs.value?.[0]?.focus()
})

function type(field: DetailField, value: string) {
  typed.value = { ...typed.value, [field]: value }
}
function useRead(field: DetailField) {
  const offer = fields.value.find((f) => f.field === field)?.v.offer
  if (offer !== undefined) type(field, offer)
}
</script>

<template>
  <div
    :class="[
      'grid items-start gap-x-3 gap-y-4',
      sheet ? 'grid-cols-2' : 'grid-cols-2 @min-[440px]/dialog:grid-cols-3',
    ]"
  >
    <div
      v-for="{ v, ...f } in fields"
      :key="f.field"
      :class="[
        'flex min-w-0 flex-col gap-1.5',
        f.field === 'title' || f.field === 'composer' ? 'col-span-full' : f.field === 'tempo' && (sheet ? 'col-span-2' : 'col-span-2 @min-[440px]/dialog:col-span-1'),
      ]"
    >
      <label :for="`${id}-${f.field}`" class="text-meta font-semibold text-ink-2">{{
        f.label
      }}</label>
      <span class="relative">
        <input
          :id="`${id}-${f.field}`"
          ref="inputs"
          :value="v.value"
          :readonly="v.state === 'reading'"
          :placeholder="v.state === 'reading' ? undefined : f.placeholder"
          :aria-describedby="`${id}-${f.field}-help`"
          :aria-busy="v.state === 'reading' ? 'true' : undefined"
          :class="[
            'block w-full rounded-control border border-hair-strong bg-card px-3 font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
            sheet ? 'h-11 text-title' : 'h-10 text-body pointer-coarse:h-11',
          ]"
          @input="type(f.field, ($event.target as HTMLInputElement).value)"
        />
        <span
          v-if="v.state === 'reading'"
          class="waiting pointer-events-none absolute top-1/2 left-3 h-2.5 w-[140px] max-w-[calc(100%-24px)] -translate-y-1/2 rounded-full bg-track"
          data-testid="detail-reading"
        />
      </span>
      <p
        :id="`${id}-${f.field}-help`"
        :class="[
          'flex min-h-4 flex-wrap items-center gap-x-[5px] text-label',
          v.state === 'reading' ? 'font-semibold text-accent' : 'font-normal text-ink-2',
        ]"
      >
        <template v-if="v.offer !== undefined">
          Maestro read “{{ v.offer }}” ·
          <button
            type="button"
            class="-my-2 inline-flex min-h-8 items-center rounded-sm font-semibold text-accent outline-none focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:min-h-11"
            @click="useRead(f.field)"
          >
            Use it
          </button>
        </template>
        <template v-else-if="v.state === 'read' && v.read">
          <Icon name="image" :size="12" />{{ readFrom(v.read, source.names)
          }}{{ f.field === 'title' ? ' · check the spelling' : '' }}
        </template>
        <template v-else-if="v.state === 'reading'">Waiting for Maestro…</template>
        <template v-else-if="v.state === 'missing'">{{ missing }}</template>
      </p>
    </div>

    <p class="col-span-full text-meta text-ink-2">
      Maestro fills in what it can read; anything you type stays as you typed it.<template v-if="reading">
        Maestro keeps transcribing while you type.</template
      >
    </p>
  </div>
</template>

<style scoped>
/* a field waiting for Maestro: its bar pulses for as long as it waits */
.waiting {
  animation: waiting 1.2s ease-in-out infinite;
}
@keyframes waiting {
  50% {
    opacity: 0.25;
  }
}
</style>
