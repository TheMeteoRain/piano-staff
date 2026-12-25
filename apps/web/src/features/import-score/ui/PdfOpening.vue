<script setup lang="ts">
// A PDF's pages being drawn on the device: the file row with a spinner and
// "Opening PDF · page 3 of 6 · 33%" (the pages drawn so far) over a 6px
// track; until the PDF says how many pages it has, the track has no share.
import { computed } from 'vue'
import { Icon } from '@/shared/ui/icon'
import { ProgressTrack } from '@/shared/ui/progress-track'

const props = defineProps<{
  name: string
  /** the page being drawn, 1-based; 0 before the PDF is open */
  page: number
  pages: number
}>()

const share = computed(() =>
  props.pages ? (props.page - 1) / props.pages : undefined,
)
</script>

<template>
  <div>
    <div class="flex items-center gap-3">
      <span
        class="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
      >
        <Icon name="file" :size="18" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-body font-semibold text-ink">{{
          name
        }}</span>
        <span
          class="mt-0.5 flex items-center gap-1.5 text-meta font-semibold text-ink"
          role="status"
        >
          <Icon
            name="loader-circle"
            :size="14"
            class="shrink-0 animate-spin text-accent"
          />Opening PDF<template v-if="page">
            · page {{ page }} of {{ pages }} ·
            {{ Math.round(share! * 100) }}%</template
          >
        </span>
      </span>
    </div>
    <ProgressTrack label="Opening PDF" :value="share" class="mt-3.5" />
  </div>
</template>
