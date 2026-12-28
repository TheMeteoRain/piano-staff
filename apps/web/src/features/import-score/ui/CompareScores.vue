<script setup lang="ts">
// A score imported again, beside the one it would replace (DESIGN.md, Import
// again): what can be told about both, then Replace. A worse one is refused:
// the score in the library stays, and the new one can be added beside it.
import { computed } from 'vue'
import { maestroName } from '@piano-staff/core'
import type { ScoreComparison, ScoreState } from '@piano-staff/core/score-edit'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

const props = defineProps<{
  title: string
  comparison: ScoreComparison
  /** the score is being saved */
  saving?: boolean
  /** it couldn't be saved */
  failed?: boolean
}>()
const emit = defineEmits<{
  replace: []
  separate: []
  /** the new one is let go */
  keep: []
  /** closed without a choice */
  close: []
}>()

const c = computed(() => props.comparison)
const WORSE = {
  off: 'The new one has more measures that don’t add up, so yours was kept.',
  measures: 'The new one has fewer measures, so yours was kept.',
  unsure: 'Maestro was less sure of the new one, so yours was kept.',
}
const line = computed(() => {
  const { worse, now, next } = c.value
  if (worse) return WORSE[worse]
  if (next.off < now.off) return 'The new one has fewer measures to check.'
  if (now.unsure !== undefined && next.unsure !== undefined && next.unsure < now.unsure)
    return 'Maestro was surer of the new one.'
  if (next.measures > now.measures) return 'The new one has more measures.'
  return 'Neither is better by these numbers.'
})
const by = (s: ScoreState) => (s.maestro === undefined ? '–' : maestroName(s.maestro))
/** `better`: whether the new number is better, or undefined when neither is */
const rows = computed(() => {
  const { now, next } = c.value
  const row = (label: string, a: number, b: number, more = false) => ({
    label,
    now: String(a),
    next: String(b),
    better: a === b ? undefined : b > a === more,
  })
  return [
    ...(now.maestro !== undefined || next.maestro !== undefined
      ? [{ label: 'Transcribed by', now: by(now), next: by(next), better: undefined }]
      : []),
    row('Measures', now.measures, next.measures, true),
    row('Don’t add up', now.off, next.off),
    ...(now.unsure !== undefined && next.unsure !== undefined
      ? [row('Less sure lines', now.unsure, next.unsure)]
      : []),
  ]
})
</script>

<template>
  <Dialog
    :open="true"
    :title="c.worse ? `${title} was not replaced` : `Replace ${title}?`"
    :width="480"
    @update:open="(on: boolean) => on || emit('close')"
  >
    <p class="text-pretty text-ink-2">
      {{ line }}
      <template v-if="!c.worse && c.edits">
        You have edited this score, and
        <strong class="font-semibold text-ink">your edits are lost</strong>
        if you replace it.
      </template>
    </p>
    <table class="mt-4 w-full text-control tabular-nums" data-testid="compare">
      <thead>
        <tr class="text-meta text-ink-2">
          <td></td>
          <th scope="col" class="py-1.5 text-right font-semibold">In your Library</th>
          <th scope="col" class="w-24 py-1.5 text-right font-semibold">New</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.label" class="border-t border-hair">
          <th scope="row" class="py-2 text-left font-normal text-ink-2">{{ row.label }}</th>
          <td class="py-2 text-right">{{ row.now }}</td>
          <td
            :class="[
              'py-2 text-right',
              row.better !== undefined && 'font-bold',
              row.better === true && 'text-ok',
              row.better === false && 'text-warn',
            ]"
          >
            {{ row.next }}
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="failed" role="alert" class="mt-3 font-semibold text-warn">
      It couldn’t be saved. Your score is as it was.
    </p>
    <template #footer>
      <template v-if="c.worse">
        <Button
          kind="ghost"
          label="Add as a separate score"
          class="me-auto"
          :loading="saving"
          @press="emit('separate')"
        />
        <Button label="Done" @press="emit('keep')" />
      </template>
      <template v-else>
        <Button kind="ghost" label="Keep the old one" @press="emit('keep')" />
        <Button label="Replace" :loading="saving" @press="emit('replace')" />
      </template>
    </template>
  </Dialog>
</template>
