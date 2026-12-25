<script setup lang="ts">
// A drill's staff thumbnail on white paper (or in the dark theme's colours
// with Match theme): the staff its row shows on the
// Exercises screen, or one item (a missed note, key or chord) on results.
// An image engraved in the score WebView, kept for the visit.
import { ref, watch } from 'nativescript-vue'
import { drillCardMei, itemMei, type DrillId } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import { thumbnailImage } from '../model/thumbnails'

const props = defineProps<{
  drill: DrillId
  item?: string
  width: number
  height: number
}>()
const { thumbnails } = useAdapters()
const { dark, paperClass } = useNotationPaper()
const src = ref('')

watch(
  () => [props.drill, props.item, props.width, dark.value],
  async () => {
    const mei = props.item
      ? itemMei(props.drill, props.item)
      : drillCardMei(props.drill, { notes: 4 })
    try {
      src.value = await thumbnailImage(thumbnails, mei, props.width, dark.value)
    } catch (error) {
      console.log(`[drill thumbnail] ${String(error)}`)
    }
  },
  { immediate: true },
)
</script>

<template>
  <StaffThumbnail
    :height="height"
    :width="width"
    :class="paperClass"
    accessibilityHidden="true"
  >
    <Image
      v-if="src"
      :src="src"
      stretch="aspectFit"
      class="drill-thumb-image"
    />
  </StaffThumbnail>
</template>

<style>
.drill-thumb-image {
  margin: 6 8;
}
</style>
