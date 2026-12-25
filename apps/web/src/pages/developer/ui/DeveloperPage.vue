<script setup lang="ts">
// Index of the developer pages (for developers), the
// switch for saving photo imports for training (README, Photo import
// captures) and Device view, which forces the on-phone screens either way.
import { onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'
import { captureFolder, captureOn, setCaptureOn } from '@/features/import-score'
import { standIns } from '@/shared/lib/development-tools'
import { deviceView } from '@/shared/lib/on-phone'
import { SegmentedControl } from '@/shared/ui/segmented'
import { Switch } from '@/shared/ui/switch'

const PAGES = [
  { label: 'UI kit', to: '/dev/ui' },
  { label: 'Engine', to: '/dev/engine' },
]

const DEVICE_VIEWS = [
  { value: 'auto', label: 'Auto' },
  { value: 'phone', label: 'Phone' },
  { value: 'desktop', label: 'Desktop' },
]

const capture = ref(captureOn())
watch(capture, setCaptureOn)

// the dev server says where captures go; other builds have no capture folder
const folder = ref('')
onMounted(async () => {
  folder.value = await captureFolder()
})
</script>

<template>
  <h1 class="text-display">Developer</h1>
  <nav aria-label="Developer pages" class="mt-6 flex max-w-md flex-col gap-2">
    <RouterLink
      v-for="page in PAGES"
      :key="page.to"
      :to="page.to"
      class="flex h-12 items-center justify-between rounded-control border border-hair bg-card px-4 text-body font-medium text-ink shadow-rest transition-[color,background-color] duration-150 pointer-fine:hover:bg-card-hover"
    >
      {{ page.label }}
      <ChevronRight class="size-4 text-ink-2" aria-hidden="true" />
    </RouterLink>
  </nav>
  <!-- captures go to the developer's own machine -->
  <div v-if="standIns" class="mt-6 flex max-w-md items-start justify-between gap-4 rounded-control border border-hair bg-card p-4 shadow-rest">
    <div>
      <label for="import-capture" class="text-body font-medium text-ink">Save photo imports for training</label>
      <p class="mt-1 text-meta text-ink-2" data-testid="capture-folder">
        {{ folder ? `Saved to ${folder}` : 'Saved by the dev server (pnpm dev) to .omr-captures/' }}
      </p>
    </div>
    <Switch id="import-capture" v-model="capture" />
  </div>
  <div class="mt-3 flex max-w-md flex-wrap items-start justify-between gap-x-4 gap-y-3 rounded-control border border-hair bg-card p-4 shadow-rest">
    <div class="min-w-0 flex-1 basis-48">
      <p id="device-view" class="text-body font-medium text-ink">Device view</p>
      <p class="mt-1 text-meta text-ink-2">
        Whether narrow windows show the phone's screens, sheets and tab bar. Auto shows them on a phone only.
      </p>
    </div>
    <SegmentedControl
      v-model="deviceView"
      :items="DEVICE_VIEWS"
      aria-labelledby="device-view"
      class="pointer-coarse:*:h-11!"
    />
  </div>
</template>
