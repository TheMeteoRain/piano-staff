<script setup lang="ts">
// A piece's details, to correct what was read or typed: Title, Composer and
// Arranger, then Key, Time and Tempo in a row (over two in a narrow window).
// The fields start with what the piece has, the title focused and selected.
// Save hands over only what differs. A value that can't be read is marked
// under its field and nothing is saved; a time some measures no longer add
// up to is said first, then Save saves it anyway, or saves it and opens the
// editor (not offered `in-editor`). Edits not saved in the editor have to be
// finished there before the score is corrected here.
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import {
  DETAIL_HELP,
  detailChanges,
  offLine,
  type DetailChanges,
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
  inEditor?: boolean
  save: (changes: DetailChanges, anyway: boolean) => Promise<DetailsSaved>
}>()
/** the piece's score is wanted in the editor */
const emit = defineEmits<{ editor: [] }>()
const open = defineModel<boolean>('open', { required: true })

const id = useId()
const FIELDS: { field: keyof DetailTexts; label: string; placeholder?: string; class: string }[] = [
  { field: 'title', label: 'Title', class: 'col-span-full' },
  { field: 'composer', label: 'Composer', placeholder: 'Optional', class: 'col-span-full' },
  { field: 'arranger', label: 'Arranger', placeholder: 'Optional', class: 'col-span-full' },
  { field: 'key', label: 'Key', placeholder: 'G major', class: 'col-span-2' },
  { field: 'time', label: 'Time', placeholder: '3/4', class: '' },
  { field: 'tempo', label: 'Tempo', placeholder: '80 bpm', class: '' },
]

const was = ref(props.details)
const typed = ref({ ...props.details })
const changes = computed(() => detailChanges(was.value, typed.value, props.quarters))
/** Save was pressed: wrong fields are marked, until they are right */
const tried = ref(false)
const wrong = (field: string) => tried.value && changes.value.wrong.some((f) => f === field)
const saving = ref(false)
const result = ref<Exclude<DetailsSaved['kind'], 'saved'> | 'failed'>()
const off = ref('')
const inputs = useTemplateRef<HTMLInputElement[]>('inputs')

watch(open, async (now) => {
  if (!now) return
  was.value = props.details
  typed.value = { ...props.details }
  tried.value = false
  result.value = undefined
  await nextTick()
  inputs.value?.[0]?.select()
}, { immediate: true })
// what was said holds for the details as they were then
watch(typed, () => (result.value = undefined), { deep: true })

async function save(thenEdit = false) {
  if (saving.value) return
  tried.value = true
  const [first] = changes.value.wrong
  if (first) {
    inputs.value?.[FIELDS.findIndex((f) => f.field === first)]?.focus()
    return
  }
  saving.value = true
  try {
    const saved = await props.save(changes.value, result.value === 'off')
    if (saved.kind === 'saved') {
      open.value = false
      if (thenEdit) emit('editor')
      return
    }
    if (saved.kind === 'off') off.value = offLine(saved.measures, saved.time)
    result.value = saved.kind
  } catch (error) {
    console.warn('Could not save the details', error)
    result.value = 'failed'
  } finally {
    saving.value = false
  }
}
function toEditor() {
  open.value = false
  emit('editor')
}
</script>

<template>
  <Dialog v-model:open="open" title="Details" :width="480">
    <form
      :id="id"
      class="grid grid-cols-2 items-start gap-x-3 gap-y-4 @min-[420px]/dialog:grid-cols-4"
      @submit.prevent="save()"
    >
      <div
        v-for="f in FIELDS"
        :key="f.field"
        :class="['flex min-w-0 flex-col gap-1.5', f.class]"
      >
        <label :for="`${id}-${f.field}`" class="text-meta font-semibold text-ink-2">{{
          f.label
        }}</label>
        <input
          :id="`${id}-${f.field}`"
          ref="inputs"
          v-model="typed[f.field]"
          autocomplete="off"
          :placeholder="f.placeholder"
          :readonly="saving"
          :aria-required="f.field === 'title' || undefined"
          :aria-invalid="wrong(f.field) || undefined"
          :aria-describedby="wrong(f.field) ? `${id}-${f.field}-help` : undefined"
          class="block h-10 w-full rounded-control border border-hair-strong bg-card px-3 text-body font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:border-warn pointer-coarse:h-11"
        />
        <p
          v-if="wrong(f.field)"
          :id="`${id}-${f.field}-help`"
          class="text-label font-semibold text-warn"
        >
          {{ DETAIL_HELP[f.field as keyof typeof DETAIL_HELP] }}
        </p>
      </div>
      <button type="submit" hidden />
    </form>
    <div
      v-if="result"
      role="alert"
      class="mt-4 flex items-start gap-2.5 rounded-control bg-warn-soft px-3 py-2.5"
    >
      <Icon name="triangle-alert" :size="18" class="shrink-0 text-warn" />
      <p class="text-meta text-ink">
        <template v-if="result === 'off'"
          >{{ off }} You can fix {{ off.startsWith('1 ') ? 'it' : 'them' }} in the editor.</template
        >
        <template v-else-if="result === 'unsaved-edits'"
          >This piece has changes in the editor that aren’t saved. Save or discard them there
          before you change its key, time or tempo.</template
        >
        <template v-else>The details couldn’t be saved. Nothing was changed.</template>
      </p>
    </div>
    <template #footer>
      <!-- in a narrow window the two ways to save fill the row; × closes -->
      <Button
        kind="ghost"
        label="Cancel"
        :class="result === 'off' && !inEditor && 'max-[419px]:hidden'"
        @press="open = false"
      />
      <Button
        v-if="result === 'unsaved-edits'"
        kind="ghost"
        label="Open editor"
        @press="toEditor"
      />
      <Button
        v-if="result === 'off' && !inEditor"
        kind="ghost"
        label="Save and open editor"
        :disabled="saving"
        @press="save(true)"
      />
      <Button label="Save" :loading="saving" @press="save()" />
    </template>
  </Dialog>
</template>
