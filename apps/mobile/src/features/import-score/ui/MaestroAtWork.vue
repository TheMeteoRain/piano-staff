<script setup lang="ts">
// Maestro at work (FEATURES.md › Maestro at work): the stack of papers, an
// illustration of the reading drawn in a WebView as web draws it and never
// the learner's photos. It plays from core's stack timeline, fed every
// report the real reading makes; at the sheet's width it scales down from
// 440×370 (350×294 on a 390pt phone). Its motion always plays.
import { ref, watch } from 'nativescript-vue'
import type { EventData, View } from '@nativescript/core'
import type { ReadingProgress } from '@piano-staff/core'
import { useNotationPaper } from '@/shared/lib/notation-paper'

const props = defineProps<{
  progress: ReadingProgress
  /** how many photos and pages were sent to the reader */
  photos: number
  /** opened as the reading started: it plays from the first photo */
  fresh?: boolean
}>()

const { themeDark } = useNotationPaper()
const height = ref(0)
let page: { executeJavaScript(script: string): Promise<unknown> } | undefined

const run = (script: string) =>
  page?.executeJavaScript(script).catch(() => undefined)
const report = (progress: ReadingProgress) =>
  run(`window.atWork.report(${JSON.stringify(progress)})`)

function onLoaded(e: EventData) {
  page = e.object as unknown as typeof page
  void run(
    `window.atWork.start(${props.photos}, ${!!props.fresh}, '${themeDark.value ? 'dark' : 'light'}')`,
  )
  void report(props.progress)
}
watch(() => props.progress, report)

function onLayout(e: EventData) {
  const width = (e.object as View).getActualSize().width
  const next = Math.round((Math.min(width, 440) * 370) / 440)
  if (next !== height.value) height.value = next
}
</script>

<template>
  <GridLayout
    :height="height || undefined"
    testID="photo-view"
    @layoutChanged="onLayout"
  >
    <AWebView
      src="https://appassets.androidplatform.net/at-work-webview/index.html"
      scrollBarIndicatorVisible="false"
      isUserInteractionEnabled="false"
      accessibilityHidden="true"
      backgroundColor="transparent"
      @loadFinished="onLoaded"
    />
  </GridLayout>
</template>
