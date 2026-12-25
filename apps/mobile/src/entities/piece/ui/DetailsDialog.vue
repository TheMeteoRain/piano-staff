<script setup lang="ts">
// A piece's details, to correct what was read or typed, as on the web phone
// but with Save alone (the phone has no editor): a full-screen dialog with
// Title, Composer and Arranger, then Key, and Time and Tempo side by side,
// over one full-width Save. (Not a bottom sheet: its height changes with the
// keyboard, which leaves the old frame drawn behind it on Android.) The fields start with what
// the piece has, and Save hands over only what differs. A value that can't
// be read is marked under its field and nothing is saved; a time some
// measures no longer add up to is said first, then Save saves it anyway.
import { computed, ref, watch } from 'nativescript-vue'
import { Utils, type PropertyChangeData } from '@nativescript/core'
import {
  DETAIL_HELP,
  detailChanges,
  offLine,
  type DetailChanges,
  type DetailField,
  type DetailTexts,
} from '@piano-staff/core'
import type { DetailsSaved } from '@piano-staff/core/score-edit'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{
  details: DetailTexts
  /** the length of the beat its tempo counts, in quarters */
  quarters?: number
  save: (changes: DetailChanges, anyway: boolean) => Promise<DetailsSaved>
}>()
const open = defineModel<boolean>('open', { required: true })

const FIELDS: {
  field: keyof DetailTexts
  label: string
  hint: string
  row: number
  col: number
  span: number
}[] = [
  { field: 'title', label: 'Title', hint: '', row: 0, col: 0, span: 3 },
  { field: 'composer', label: 'Composer', hint: 'Optional', row: 1, col: 0, span: 3 },
  { field: 'arranger', label: 'Arranger', hint: 'Optional', row: 2, col: 0, span: 3 },
  { field: 'key', label: 'Key', hint: 'G major', row: 3, col: 0, span: 3 },
  { field: 'time', label: 'Time', hint: '3/4', row: 4, col: 0, span: 1 },
  { field: 'tempo', label: 'Tempo', hint: '80 bpm', row: 4, col: 2, span: 1 },
]

const was = ref(props.details)
const typed = ref(props.details)
const changes = computed(() => detailChanges(was.value, typed.value, props.quarters))
/** Save was tapped: wrong fields are marked, until they are right */
const tried = ref(false)
const wrong = (field: string) => tried.value && changes.value.wrong.some((f) => f === field)
const saving = ref(false)
/** what Save said instead of saving */
const notice = ref('')
/** the notice is about the measures: Save again saves anyway */
const warned = ref(false)

watch(
  open,
  (now) => {
    if (!now) return
    was.value = typed.value = props.details
    tried.value = false
    notice.value = ''
    warned.value = false
  },
  { immediate: true },
)

function type(field: keyof DetailTexts, e: PropertyChangeData) {
  const value = String(e.value ?? '')
  if (typed.value[field] === value) return
  typed.value = { ...typed.value, [field]: value }
  // what was said holds for the details as they were then
  notice.value = ''
  warned.value = false
}

async function save() {
  if (saving.value) return
  tried.value = true
  if (changes.value.wrong.length) return
  Utils.dismissSoftInput()
  saving.value = true
  try {
    const saved = await props.save(changes.value, warned.value)
    if (saved.kind === 'saved') open.value = false
    else if (saved.kind === 'off') {
      warned.value = true
      notice.value = offLine(saved.measures, saved.time)
    } else notice.value = 'This piece has changes that aren’t saved.'
  } catch (error) {
    console.warn('Could not save the details', error)
    notice.value = 'The details couldn’t be saved. Nothing was changed.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open" title="Details">
    <StackLayout>
      <GridLayout columns="*, 12, *" rows="auto, auto, auto, auto, auto">
        <StackLayout
          v-for="f in FIELDS"
          :key="f.field"
          :row="f.row"
          :col="f.col"
          :colSpan="f.span"
          class="piece-details-field"
        >
          <Label :text="f.label" class="piece-details-label" />
          <TextField
            :text="typed[f.field]"
            :hint="f.hint"
            :editable="!saving"
            :accessibilityLabel="f.label"
            :testID="`details-${f.field}`"
            returnKeyType="done"
            :class="['piece-details-input', { wrong: wrong(f.field) }]"
            @textChange="(e: PropertyChangeData) => type(f.field, e)"
          />
          <Label
            v-if="wrong(f.field)"
            :text="DETAIL_HELP[f.field as DetailField]"
            textWrap="true"
            class="piece-details-help"
          />
        </StackLayout>
      </GridLayout>
      <GridLayout
        v-if="notice"
        columns="auto, *"
        class="piece-details-notice"
        accessibilityRole="alert"
      >
        <Icon col="0" name="triangle-alert" :size="18" class="piece-details-warn" />
        <Label col="1" :text="notice" textWrap="true" class="piece-details-said" />
      </GridLayout>
      <Button label="Save" :loading="saving" class="piece-details-save" @press="save" />
    </StackLayout>
  </Dialog>
</template>

<style>
.piece-details-field {
  margin-bottom: 14;
}
.piece-details-label {
  margin-bottom: 6;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.piece-details-input {
  height: 44;
  padding: 0 12;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--card);
  font-family: Figtree-Medium;
  font-size: 17;
  color: var(--ink);
  placeholder-color: var(--ink-2);
}
.piece-details-input:focus {
  border-color: var(--accent);
}
.piece-details-input.wrong {
  border-color: var(--warn);
}
.piece-details-help {
  margin-top: 6;
  font-family: Figtree-SemiBold;
  font-size: 12;
  color: var(--warn);
}
.piece-details-notice {
  margin-top: 2;
  padding: 10 12;
  border-radius: 8;
  background-color: var(--warn-soft);
}
.piece-details-warn {
  margin-right: 10;
  color: var(--warn);
}
.piece-details-said {
  font-size: 13;
  color: var(--ink);
}
.piece-details-save {
  margin-top: 14;
}
</style>
