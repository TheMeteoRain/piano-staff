<script setup lang="ts">
// A score imported again, beside the one it would replace (DESIGN.md, Import
// again): what can be told about both, then Replace. A worse one is refused:
// the score in the library stays, and the new one can be added beside it.
import { computed } from 'vue'
import { comparisonLine, comparisonRows, type ScoreComparison } from '@piano-staff/core/score-edit'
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
const line = computed(() => comparisonLine(c.value))
const rows = computed(() => comparisonRows(c.value))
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
