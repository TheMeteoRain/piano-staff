<script setup lang="ts">
// A piece's staff thumbnail: the first bars of its piano staves, a PNG
// engraved once on white paper, or in the dark theme's colours with Match
// theme (ThumbnailImages), shown from the score's
// start at the frame's height so the clef always shows; the rest is cut off
// at the frame's edge. Blank paper while it engraves.
import type { Piece } from '@piano-staff/core'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import { usePicture } from '../model/picture'

const props = defineProps<{ piece: Piece; height: number }>()
const { src, paperClass } = usePicture(() => props.piece, 'image')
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
        loadMode="async"
        top="6"
        left="8"
      />
    </AbsoluteLayout>
  </StaffThumbnail>
</template>
