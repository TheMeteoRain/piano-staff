<script setup lang="ts">
// A game's drill staff: the MEI snippet engraved in the score WebView as a
// white-paper image (dark-theme colours with Match theme), as wide as the space allows without growing taller
// than it, centred. Notes are coloured by their state (past, current,
// right, wrong, next, later). The `under` and default slots get where each
// note sits in points ({ x, y }) and the image size, for marks drawn under
// and over the music. The previous image stays until the next one is
// ready, so the staff never blinks between questions. With `crop` the
// image is trimmed to the music; `room` keeps points above and below it for
// marks, which the slots then place from the image's top.
import { computed, ref, watch } from 'nativescript-vue'
import type { EventData, View } from '@nativescript/core'
import type { SnippetImage } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useNotationPaper } from '@/shared/lib/notation-paper'

const props = defineProps<{
  mei: string
  crop?: boolean
  room?: { above: number; below: number }
}>()
const above = computed(() => props.room?.above ?? 0)
const below = computed(() => props.room?.below ?? 0)
const { thumbnails } = useAdapters()
const { dark } = useNotationPaper()
const box = ref({ width: 0, height: 0 })
const image = ref<SnippetImage>()

function onLayout(e: EventData) {
  const { width, height } = (e.object as View).getActualSize()
  if (width !== box.value.width || height !== box.value.height)
    box.value = { width, height }
}

watch(
  () => [props.mei, box.value.width, dark.value] as const,
  async ([mei, width, inDark]) => {
    if (!width) return
    const started = Date.now()
    try {
      const next = await thumbnails.snippet(mei, Math.round(width), {
        crop: props.crop,
        dark: inDark,
      })
      if (mei !== props.mei) return
      image.value = next
      console.log(`[drill staff] engraved in ${Date.now() - started} ms`)
    } catch (error) {
      console.log(`[drill staff] ${String(error)}`)
    }
  },
)

const size = computed(() => {
  const ratio = image.value?.ratio ?? 0
  if (!ratio) return { width: 0, height: 0 }
  const height = box.value.height - above.value - below.value
  const width = Math.min(box.value.width, Math.max(height, 0) / ratio)
  return { width, height: width * ratio }
})
const positions = computed(() => {
  const out: Record<string, { x: number; y: number }> = {}
  for (const [id, p] of Object.entries(image.value?.positions ?? {}))
    out[id] = {
      x: p.x * size.value.width,
      y: above.value + p.y * size.value.height,
    }
  return out
})
</script>

<template>
  <GridLayout @layoutChanged="onLayout">
    <GridLayout
      v-if="image"
      :width="size.width"
      :height="size.height + above + below"
      horizontalAlignment="center"
      verticalAlignment="center"
    >
      <AbsoluteLayout>
        <slot name="under" :positions="positions" :size="size" />
      </AbsoluteLayout>
      <Image
        :src="image.src"
        stretch="fill"
        :height="size.height"
        :marginTop="above"
        verticalAlignment="top"
      />
      <AbsoluteLayout>
        <slot :positions="positions" :size="size" />
      </AbsoluteLayout>
    </GridLayout>
  </GridLayout>
</template>
