<script setup lang="ts">
// A piece's staff thumbnail: the first four bars of its piano staves, a PNG
// engraved once on white paper, or in the dark theme's colours with Match
// theme (ThumbnailImages), shown from the score's
// start at the frame's height so the clef always shows; the rest is cut off
// at the frame's edge. Blank paper while it engraves.
import { ref, watch } from 'nativescript-vue'
import type { Piece } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'

const props = defineProps<{ piece: Piece; height: number }>()
const { thumbnails } = useAdapters()
const { dark, paperClass } = useNotationPaper()
const src = ref('')

watch(
  () => [`${props.piece.scoreHash}:${props.piece.edits}`, dark.value] as const,
  async ([shown, inDark]) => {
    const { piece } = props
    src.value = ''
    try {
      const image = await thumbnails.image(piece, { dark: inDark })
      if (piece.id === props.piece.id && shown === `${props.piece.scoreHash}:${props.piece.edits}` && inDark === dark.value)
        src.value = image
    } catch (error) {
      console.log(`[thumbnail] ${shown}: ${String(error)}`)
    }
  },
  { immediate: true },
)
</script>

<template>
  <StaffThumbnail
    :height="height"
    :class="paperClass"
    accessibilityHidden="true"
  >
    <!-- an AbsoluteLayout measures the image at its own width, so it can
         run past the frame and be clipped instead of shrinking -->
    <AbsoluteLayout clipToBounds="true">
      <Image
        v-if="src"
        :src="src"
        :height="height - 12"
        stretch="aspectFit"
        top="6"
        left="8"
      />
    </AbsoluteLayout>
  </StaffThumbnail>
</template>
