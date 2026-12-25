<script setup lang="ts">
// The import's step list over a 6px track: done steps get an ok check, the
// current one an indigo spinner, waiting ones a hairline circle. No step
// reports a share, so the track only moves.
import type { ImportStep } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import { ProgressTrack } from '@/shared/ui/progress-track'

const props = defineProps<{ step: ImportStep; fileName: string }>()

const STEPS: ImportStep[] = ['reading', 'checking', 'saving']
const label = (step: ImportStep) =>
  ({
    reading: `Reading ${props.fileName}`,
    checking: 'Laying out the score',
    saving: 'Saving to this device',
  })[step]
</script>

<template>
  <div>
    <ol class="flex flex-col gap-3" aria-live="polite">
      <li
        v-for="(item, i) in STEPS"
        :key="item"
        class="flex items-center gap-3 text-body"
      >
        <Icon
          v-if="i < STEPS.indexOf(step)"
          name="check"
          :size="18"
          class="text-ok"
        />
        <Icon
          v-else-if="item === step"
          name="loader-circle"
          :size="18"
          class="animate-spin text-accent"
        />
        <Icon v-else name="circle" :size="18" class="text-hair-strong" />
        <span
          :class="item === step ? 'font-semibold text-ink' : 'text-ink-2'"
          >{{ label(item) }}</span
        >
      </li>
    </ol>
    <ProgressTrack :label="label(step)" class="mt-5" />
  </div>
</template>
