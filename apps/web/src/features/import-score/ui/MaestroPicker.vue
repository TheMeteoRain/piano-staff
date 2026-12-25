<script setup lang="ts">
// Arrange's "AI model" field: which Maestro transcribes this import, its
// label above it as text fields have. Closed, one field-height row with the
// chosen Maestro's name and best-for line and a chevron (on phone the
// best-for line under the name). Open, the list of Maestros: in a popover
// above the field on tablet and desktop, in a bottom sheet on phone; it
// scrolls past about six rows. The field pressed again, or a pick (the chosen
// one too), closes it.
import { computed, ref, useTemplateRef } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverAnchor } from 'reka-ui'
import { maestroName, type Maestro } from '@piano-staff/core'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'
import MaestroList from './MaestroList.vue'

const props = defineProps<{
  maestros: readonly Maestro[]
  /** the number of one that isn't out yet: listed, but not to be picked */
  coming?: number
  sheet: boolean
}>()
const chosen = defineModel<number>({ required: true })
const open = ref(false)
const field = useTemplateRef('field')
/** a press on the field is the field's own: it closes the list */
const onField = (e: CustomEvent<{ originalEvent: Event }>) =>
  field.value?.contains(e.detail.originalEvent.target as Node) && e.preventDefault()
const current = computed(() => props.maestros.find((m) => m.number === chosen.value))

function pick(n: number) {
  chosen.value = n
  open.value = false
}
</script>

<template>
  <div>
    <p id="read-with" class="mb-1.5 text-meta font-semibold text-ink-2">
      AI model
    </p>
    <PopoverRoot v-model:open="open">
      <PopoverAnchor as-child>
        <button
          ref="field"
          type="button"
          aria-haspopup="listbox"
          :aria-expanded="open"
          aria-labelledby="read-with read-with-value"
          data-testid="read-with"
          :class="[
            'flex w-full min-w-0 items-center gap-2 rounded-control border bg-card px-3 text-left outline-none pointer-fine:hover:bg-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
            open && !sheet ? 'border-accent' : 'border-hair-strong',
            sheet ? 'min-h-[46px] py-1.5' : 'h-10 pointer-coarse:h-[44px]',
          ]"
          @click="open = !open"
        >
          <span
            id="read-with-value"
            :class="['min-w-0 flex-1', sheet ? 'flex flex-col' : 'flex items-baseline gap-2.5']"
          >
            <span class="shrink-0 text-control font-semibold text-ink">{{ maestroName(chosen) }}</span>
            <span class="truncate text-meta text-ink-2">{{ current?.bestFor }}</span>
          </span>
          <Icon :name="open && !sheet ? 'chevron-up' : 'chevron-down'" :size="16" class="shrink-0 text-ink-2" />
        </button>
      </PopoverAnchor>
      <PopoverPortal v-if="!sheet">
        <PopoverContent
          side="top"
          align="start"
          :side-offset="6"
          :collision-padding="16"
          class="z-50 max-h-[372px] w-(--reka-popover-trigger-width) overflow-y-auto rounded-control border border-hair bg-card p-1 text-ink shadow-raised outline-none data-[state=open]:animate-pop-in"
          @interact-outside="onField"
        >
          <MaestroList :maestros="maestros" :coming="coming" :chosen="chosen" @pick="pick" />
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>

    <BottomSheet v-if="sheet" v-model:open="open" title="AI model">
      <MaestroList :maestros="maestros" :coming="coming" :chosen="chosen" class="-mx-3 max-h-[60dvh]" @pick="pick" />
    </BottomSheet>
  </div>
</template>
