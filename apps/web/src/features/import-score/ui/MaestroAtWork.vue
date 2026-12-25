<script setup lang="ts">
// Maestro at work (FEATURES.md › Maestro at work): an illustration of the
// reading in a 440×370 `track` view, never the learner's photos. A page's
// scrambled symbols gather onto the staves once the music is found, and the
// caret turns them into notes; a written page slides to the back of the
// pile, and the end gets one check. It follows the real reading and never
// passes it (core's followReading); the motion always plays, with no
// reduced-motion variant. On a narrow sheet it scales down to its width.
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import type { ReadingProgress } from '@piano-staff/core'
import { followReading, type Picture } from '@piano-staff/core/at-work'
import { atWorkPicture, HEIGHT, WIDTH, type Colours } from '../model/at-work-picture'

const props = defineProps<{
  progress: ReadingProgress
  /** how many photos and pages were sent to the reader */
  photos: number
  /** opened as the reading started: it plays from the first photo */
  fresh?: boolean
}>()

const started = props.progress.step === 'photos' || props.progress.step === 'lines'
const view = followReading(props.photos, props.fresh && started)
watch(() => props.progress, (progress) => view.report(progress), { immediate: true })

const canvas = useTemplateRef('canvas')
const step = shallowRef<Picture['step']>()
const page = shallowRef(1)
let raf = 0
onMounted(() => {
  const el = canvas.value!
  const ctx = el.getContext('2d')!
  const draw = atWorkPicture(ctx)
  const NAMES = ['card', 'ink-2', 'accent', 'on-accent', 'page-ink', 'page-line', 'warn-mark'] as const
  let colours: Colours
  let theme = 0
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick)
    const picture = view.frame(now)
    step.value = picture.step
    page.value = picture.page + 1
    // the theme can change under it
    const read = now > theme
    if (read) {
      theme = now + 500
      const style = getComputedStyle(el)
      colours = Object.fromEntries(NAMES.map((n) => [n, style.getPropertyValue(`--${n}`).trim()])) as Colours
    }
    // once everything stands, it is drawn only for a changed theme
    if (picture.ready !== undefined && now - picture.ready > 1000 && !read) return
    const zoom = devicePixelRatio
    if (el.width !== Math.round(WIDTH * zoom)) {
      el.width = Math.round(WIDTH * zoom)
      el.height = Math.round(HEIGHT * zoom)
    }
    ctx.setTransform(zoom, 0, 0, zoom, 0, 0)
    draw(picture, now, colours)
  }
  raf = requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div
    class="aspect-[440/370] w-full max-w-[440px] self-start overflow-hidden rounded-control bg-track"
    :data-step="step"
    :data-page="page"
    data-testid="photo-view"
    aria-hidden="true"
  >
    <!-- its pages are paper: white where the notation is -->
    <canvas ref="canvas" class="paper block size-full" />
  </div>
</template>
