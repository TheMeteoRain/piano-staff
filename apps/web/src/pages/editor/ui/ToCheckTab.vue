<script setup lang="ts">
// The To check tab (DESIGN.md, Score editor › To check): one row per issue
// Maestro left, an ember dot with what and where, the current one in the
// accent wash; a row goes to its measure. Fixed issues sit under a divider
// with an accent check. A less confident line is marked as right from its
// row while it is the current one. With none left the tab reads "All
// checked" over the fixed rows. The Printed original switch ends the list.
import { computed } from 'vue'
import { Icon } from '@/shared/ui/icon'
import { Switch } from '@/shared/ui/switch'
import type { CheckRow } from '../model/to-check'

const props = defineProps<{
  rows: CheckRow[]
  /** the current row's issue */
  current?: number
  maestro: number
}>()
const printed = defineModel<boolean>('printed', { required: true })
const emit = defineEmits<{ go: [row: CheckRow]; mark: [issue: number] }>()

const open = computed(() => props.rows.filter((r) => r.open))
const fixed = computed(() => props.rows.filter((r) => !r.open))
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col" data-testid="to-check">
    <div class="-mx-2 mt-0.5 min-h-0 flex-1 overflow-y-auto px-2 pb-1">
      <div
        v-if="!open.length"
        class="flex flex-col items-center gap-1.5 px-2 py-[18px] text-center"
      >
        <span class="grid size-9 place-items-center rounded-full bg-accent-soft text-accent">
          <Icon name="check" :size="20" />
        </span>
        <h3 class="mt-1 text-[16px] font-bold">All checked</h3>
        <p class="text-meta text-ink-2">
          Every issue Maestro {{ maestro }} found is fixed. This list goes away
          the next time you open the piece.
        </p>
      </div>
      <ul v-else class="flex flex-col gap-0.5" aria-label="Open issues">
        <li v-for="row in open" :key="row.issue">
          <button
            type="button"
            :aria-current="row.issue === current || undefined"
            :class="[
              'flex min-h-[55px] w-full items-start gap-2.5 rounded-control px-2 py-[9px] text-start transition-colors duration-150',
              row.issue === current ? 'bg-accent-soft' : 'pointer-fine:hover:bg-card-hover',
            ]"
            data-testid="check-row"
            @click="emit('go', row)"
          >
            <span class="grid size-5 shrink-0 place-items-center rounded-full bg-warn-soft text-warn">
              <Icon name="circle-alert" :size="16" />
            </span>
            <span class="flex min-w-0 flex-col gap-0.5">
              <span class="text-[14px] leading-[19px] font-semibold">{{ row.what }}</span>
              <span class="text-[12px] leading-4 text-ink-2">{{ row.where }}</span>
            </span>
          </button>
          <button
            v-if="row.kind === 'unsure' && row.issue === current"
            type="button"
            class="ms-[38px] mt-0.5 mb-1 inline-flex h-8 items-center gap-1.5 rounded-control px-2 text-meta font-semibold text-accent pointer-coarse:h-11 pointer-fine:hover:bg-card-hover"
            @click="emit('mark', row.issue)"
          >
            <Icon name="check" :size="16" />
            {{ row.measures.length > 1 ? 'Mark them as right' : 'Mark it as right' }}
          </button>
        </li>
      </ul>
      <template v-if="fixed.length">
        <hr class="my-2 border-hair" />
        <ul class="flex flex-col gap-0.5" aria-label="Fixed">
          <li v-for="row in fixed" :key="row.issue">
            <button
              type="button"
              :disabled="!row.measures.length"
              :class="[
                'flex min-h-[51px] w-full items-start gap-2.5 rounded-control px-2 py-[7px] text-start text-ink-2 transition-colors duration-150 disabled:cursor-default',
                row.issue === current ? 'bg-accent-soft' : 'pointer-fine:enabled:hover:bg-card-hover',
              ]"
              data-testid="fixed-row"
              @click="emit('go', row)"
            >
              <span class="grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                <Icon name="check" :size="16" />
              </span>
              <span class="flex min-w-0 flex-col gap-0.5">
                <span class="text-[14px] leading-[19px] font-semibold">{{ row.what }}</span>
                <span class="text-[12px] leading-4">{{ row.where }}</span>
              </span>
            </button>
          </li>
        </ul>
      </template>
    </div>
    <label
      v-if="open.length"
      class="flex h-10 shrink-0 cursor-pointer items-center justify-between px-2 text-control font-semibold"
    >
      Printed original
      <Switch v-model="printed" compact />
    </label>
  </div>
</template>
