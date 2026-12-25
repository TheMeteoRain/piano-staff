<script setup lang="ts">
// Developer tools only: the sample scores (dev-scores/) as one quiet group
// under Import's ways in, marked with the Developer wrench. Choosing one
// adds its photos as if they were picked from the device. Touch screens get
// 44px buttons.
import { ref } from 'vue'
import { Wrench } from 'lucide-vue-next'
import { sampleFiles, sampleScores, type SampleScore } from 'virtual:sample-scores'
import { Button } from '@/shared/ui/button'

defineProps<{ sheet: boolean; disabled?: boolean }>()
const emit = defineEmits<{ chosen: [files: File[]] }>()

const loading = ref<string>()
async function choose(sample: SampleScore) {
  loading.value = sample.name
  try {
    emit('chosen', await sampleFiles(sample))
  } finally {
    loading.value = undefined
  }
}

const label = ({ name, photos: { length } }: SampleScore) =>
  `${name} · ${length} photo${length === 1 ? '' : 's'}`
</script>

<template>
  <section
    aria-labelledby="sample-scores-title"
    data-testid="sample-scores"
    class="rounded-card border border-dashed border-hair-strong px-3.5 py-3"
  >
    <h3
      id="sample-scores-title"
      class="flex items-center gap-1.5 text-meta font-semibold text-ink-2"
    >
      <Wrench class="size-3.5" aria-hidden="true" />Sample scores
    </h3>
    <div class="mt-2.5 flex flex-wrap gap-2">
      <Button
        v-for="sample in sampleScores"
        :key="sample.name"
        kind="ghost"
        :size="sheet ? 'touch' : 'sm'"
        :label="label(sample)"
        :loading="loading === sample.name"
        :disabled="disabled"
        @press="choose(sample)"
      />
    </div>
  </section>
</template>
