<script setup lang="ts">
// The printed original (DESIGN.md, Score editor › The printed original): a
// card floating above the line being fixed, "Printed original · photo 2,
// line 2" with Hide, then the straightened line from the photo on white
// paper in a track surround, as wide as the page's line.
import { onBeforeUnmount, ref, watch } from 'vue'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{ crop: Blob; label: string }>()
const emit = defineEmits<{
  hide: []
  /** the crop's height over its width, once it has loaded */
  aspect: [ratio: number]
}>()
function loaded(e: Event) {
  const img = e.target as HTMLImageElement
  if (img.naturalWidth) emit('aspect', img.naturalHeight / img.naturalWidth)
}

const url = ref('')
watch(
  () => props.crop,
  (crop) => {
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = URL.createObjectURL(crop)
  },
  { immediate: true },
)
onBeforeUnmount(() => URL.revokeObjectURL(url.value))
</script>

<template>
  <section
    class="flex flex-col gap-1.5 rounded-card border border-hair bg-card px-2.5 py-2 text-ink shadow-raised"
    :aria-label="label"
    data-testid="printed-original"
  >
    <header class="flex h-[22px] items-center gap-1.5 px-0.5">
      <Icon name="file" :size="14" class="text-ink-2" />
      <span class="truncate text-[12px] font-semibold text-ink-2">{{ label }}</span>
      <button
        type="button"
        class="pointer-events-auto ms-auto -me-1 inline-flex h-7 items-center rounded-control px-1.5 text-[12px] font-semibold text-accent pointer-coarse:h-11 pointer-fine:hover:bg-card-hover"
        @click="emit('hide')"
      >
        Hide
      </button>
    </header>
    <div class="rounded-sm bg-track p-1">
      <!-- the crop is white paper in every theme -->
      <img :src="url" :alt="label" class="block w-full rounded-[2px]" @load="loaded" />
    </div>
  </section>
</template>
