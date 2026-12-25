<script setup lang="ts">
// The score's details while Maestro transcribes (FEATURES.md › Maestro at
// work › Score details), as on the web phone: Title and Composer, Key and
// Time side by side, then Tempo. Every field waits for Maestro, then is
// editable: waiting, it can't be typed in and a 140×10 track bar pulses in
// it over "Waiting for Maestro…" in the accent; found, it holds the value
// with where it was read ("From photo 1", the title adding "· check the
// spelling", "From line 1"); not found, it is empty with its placeholder
// over "Not found in the photos". What the learner types is never
// overwritten: a different reading is offered with Use it.
import { computed } from 'nativescript-vue'
import {
  CoreTypes,
  type EventData,
  type PropertyChangeData,
  type View,
} from '@nativescript/core'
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
  /** Maestro is still transcribing: a detail it hasn't tried yet waits */
  reading: boolean
}>()
const typed = defineModel<DetailValues>({ required: true })

const FIELDS: {
  field: DetailField
  label: string
  placeholder: string
  row: number
  col: number
  span: number
}[] = [
  { field: 'title', label: 'Title', placeholder: 'Type the title', row: 0, col: 0, span: 3 },
  { field: 'composer', label: 'Composer', placeholder: 'Composer (optional)', row: 1, col: 0, span: 3 },
  { field: 'key', label: 'Key', placeholder: 'Type the key', row: 2, col: 0, span: 1 },
  { field: 'time', label: 'Time', placeholder: 'Type the time', row: 2, col: 2, span: 1 },
  { field: 'tempo', label: 'Tempo', placeholder: 'Type the tempo', row: 3, col: 0, span: 3 },
]
const fields = computed(() =>
  FIELDS.map((f) => ({
    ...f,
    v: detailView(typed.value[f.field], props.read[f.field], props.reading),
  })),
)
const missing = computed(
  () => `Not found in the ${props.source.photos ? 'photos' : 'PDF'}`,
)

function type(field: DetailField, value: string) {
  if ((typed.value[field] ?? fields.value.find((f) => f.field === field)?.v.value) === value) return
  typed.value = { ...typed.value, [field]: value }
}
function useRead(field: DetailField) {
  const offer = fields.value.find((f) => f.field === field)?.v.offer
  if (offer !== undefined) type(field, offer)
}

// a field waiting for Maestro: its bar pulses for as long as it waits
function pulse(e: EventData) {
  const bar = e.object as View
  const loop = async () => {
    while (bar.isLoaded) {
      await bar.animate({ opacity: 0.25, duration: 600, curve: CoreTypes.AnimationCurve.easeInOut }).catch(() => {})
      await bar.animate({ opacity: 1, duration: 600, curve: CoreTypes.AnimationCurve.easeInOut }).catch(() => {})
    }
  }
  void loop()
}
</script>

<template>
  <GridLayout columns="*, 12, *" rows="auto, auto, auto, auto, auto" class="details">
    <StackLayout
      v-for="{ v, ...f } in fields"
      :key="f.field"
      :row="f.row"
      :col="f.col"
      :colSpan="f.span"
      class="details-field"
    >
      <Label :text="f.label" class="details-label" />
      <GridLayout>
        <TextField
          :text="v.value"
          :hint="v.state === 'reading' ? '' : f.placeholder"
          :editable="v.state !== 'reading'"
          :accessibilityLabel="f.label"
          :accessibilityHint="v.state === 'reading' ? 'Waiting for Maestro…' : undefined"
          :testID="`detail-${f.field}`"
          returnKeyType="done"
          class="details-input"
          @textChange="(e: PropertyChangeData) => type(f.field, String(e.value))"
        />
        <StackLayout
          v-if="v.state === 'reading'"
          class="details-waiting"
          horizontalAlignment="left"
          isUserInteractionEnabled="false"
          @loaded="pulse"
        />
      </GridLayout>
      <StackLayout
        v-if="v.offer !== undefined"
        orientation="horizontal"
        class="details-help-row"
      >
        <Label :text="`Maestro read “${v.offer}” · `" class="details-help" />
        <Label
          text="Use it"
          class="details-help details-use"
          accessibilityRole="button"
          @tap="useRead(f.field)"
        />
      </StackLayout>
      <StackLayout
        v-else-if="v.state === 'read' && v.read"
        orientation="horizontal"
        class="details-help-row"
      >
        <Icon name="image" :size="12" class="details-help-icon" />
        <Label
          :text="`${readFrom(v.read, source.names)}${f.field === 'title' ? ' · check the spelling' : ''}`"
          textWrap="true"
          class="details-help"
        />
      </StackLayout>
      <Label
        v-else-if="v.state === 'reading'"
        text="Waiting for Maestro…"
        class="details-help details-help-waiting"
      />
      <Label
        v-else-if="v.state === 'missing'"
        :text="missing"
        class="details-help"
      />
    </StackLayout>
    <Label
      row="4"
      colSpan="3"
      textWrap="true"
      class="details-note"
      :text="`Maestro fills in what it can read; anything you type stays as you typed it.${reading ? ' Maestro keeps transcribing while you type.' : ''}`"
    />
  </GridLayout>
</template>

<style>
.details {
  margin-top: 16;
}
.details-field {
  margin-bottom: 16;
}
.details-label {
  margin-bottom: 6;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.details-input {
  height: 44;
  padding: 0 12;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--card);
  font-family: Figtree-Medium;
  font-size: 18;
  color: var(--ink);
  placeholder-color: var(--ink-2);
}
.details-input:focus {
  border-color: var(--accent);
}
.details-waiting {
  width: 140;
  height: 10;
  margin-left: 12;
  border-radius: 5;
  vertical-align: center;
  background-color: var(--track);
}
.details-help-row {
  margin-top: 6;
}
.details-help-icon {
  margin-right: 5;
  vertical-align: center;
  color: var(--ink-2);
}
.details-help {
  font-size: 12;
  color: var(--ink-2);
}
.details-field > .details-help {
  margin-top: 6;
}
.details-help-waiting {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
.details-use {
  margin: -14 0;
  padding: 14 4;
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
.details-note {
  font-size: 13;
  color: var(--ink-2);
}
</style>
