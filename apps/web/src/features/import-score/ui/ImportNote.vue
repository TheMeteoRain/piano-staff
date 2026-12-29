<script setup lang="ts">
// What to know before photos or a PDF are chosen, under the choice itself:
// the reading can be wrong, what it takes, and where the photos go.
import { PHOTO_NOTE } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
</script>

<template>
  <section
    aria-labelledby="import-note"
    class="flex items-start gap-2.5 text-meta text-ink-2"
    data-testid="import-note"
  >
    <Icon name="info" :size="16" class="mt-0.5 shrink-0" />
    <div class="min-w-0">
      <h3 id="import-note" class="text-meta font-semibold text-ink">
        {{ PHOTO_NOTE.title }}
      </h3>
      <ul class="mt-1 list-disc space-y-1 pl-4 text-pretty">
        <li v-for="point in PHOTO_NOTE.points" :key="point">{{ point }}</li>
      </ul>
    </div>
  </section>
</template>
