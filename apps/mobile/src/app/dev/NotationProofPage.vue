<script setup lang="ts">
// Developer page (DEVELOPMENT_TOOLS builds only): proves notation on the phone. A test
// score goes through the native ScoreStore (SQLite and the documents folder)
// into the score WebView. "Page" engraves page 1 in the WebView itself;
// "Thumbnails" engraves 20 staff snippets in a hidden WebView, draws them to
// PNG there and lists them as native images.
import { ref, shallowRef } from 'nativescript-vue'
import {
  Application,
  getFileAccess,
  knownFolders,
  path,
} from '@nativescript/core'
import type { AWebView } from '@nativescript-community/ui-webview'
import { nativeScoreStore } from '@piano-staff/platform-native'
import { activeTab, goBack } from '@/shared/lib/navigation'
import { NavBar } from '@/shared/ui/nav-bar'

type Mode = 'page' | 'thumbnails'
const FIXTURE = 'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml'
// width of a thumbnail on a 375pt phone, in CSS px (= points)
const THUMB_WIDTH = 343
const mode = ref<Mode>('page')
const status = ref('Loading…')
const thumbnails = shallowRef<string[]>([])
let opened = performance.now()

const theme = () => Application.systemAppearance() ?? 'light'

function base64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

/** The test score, stored once in the library like an imported file. */
async function testScore() {
  const store = nativeScoreStore()
  const piece =
    (await store.list()).find((p) => p.title === FIXTURE) ??
    (await store.add(
      await getFileAccess().readBufferAsync(
        path.join(knownFolders.currentApp().path, 'dev-fixtures', FIXTURE),
      ),
      { title: FIXTURE, composer: 'Schumann', bars: '1', source: 'file' },
    ))
  return (await store.file(piece.scoreHash))!
}

function report(parts: string[]) {
  status.value = parts.join(' · ')
  console.log(`[notation-proof] ${mode.value}: ${status.value}`)
}

function select(next: Mode) {
  thumbnails.value = []
  status.value = 'Loading…'
  opened = performance.now()
  mode.value = next
}

async function onPageLoaded(args: { object: AWebView }) {
  try {
    const pageReady = performance.now()
    const file = await testScore()
    const stored = performance.now()
    const result = await args.object.executePromise<Record<string, number>>(
      `return window.score.show(${JSON.stringify(base64(file))}, "${theme()}")`,
      30000,
    )
    report([
      `first page ${Math.round(performance.now() - opened)} ms`,
      `html ${Math.round(pageReady - opened)}`,
      `store ${Math.round(stored - pageReady)}`,
      `verovio ${result.verovioMs}`,
      `load ${result.loadMs}`,
      `render ${result.renderMs}`,
      `${result.pageCount} pages`,
    ])
  } catch (error) {
    report([String(error)])
  }
}

async function onThumbnailerLoaded(args: { object: AWebView }) {
  try {
    const pageReady = performance.now()
    const file = await testScore()
    const result = await args.object.executePromise<{
      thumbnails: string[]
      engraveMs: number
      rasterMs: number
    }>(
      `return window.score.thumbnails(${JSON.stringify(base64(file))}, 20, "${theme()}", ${THUMB_WIDTH})`,
      60000,
    )
    thumbnails.value = result.thumbnails.map(
      (png) => `data:image/png;base64,${png}`,
    )
    // after the list has laid out its first rows
    setTimeout(() =>
      report([
        `20 thumbnails ${Math.round(performance.now() - opened)} ms`,
        `html ${Math.round(pageReady - opened)}`,
        `engrave ${result.engraveMs}`,
        `png ${result.rasterMs}`,
        `${Math.round(result.thumbnails.join('').length / 1024)} KB base64`,
      ]),
    )
  } catch (error) {
    report([String(error)])
  }
}
</script>

<template>
  <Page actionBarHidden="true">
    <GridLayout rows="auto, auto, auto, *">
      <NavBar row="0" back="Developer" @back="goBack(activeTab)" />
      <StackLayout row="1" orientation="horizontal" class="dev-modes">
        <Label
          text="Page"
          class="dev-link"
          accessibilityRole="button"
          @tap="select('page')"
        />
        <Label
          text="Thumbnails"
          class="dev-link"
          accessibilityRole="button"
          @tap="select('thumbnails')"
        />
      </StackLayout>
      <Label row="2" :text="status" textWrap="true" class="dev-status" />
      <AWebView
        v-if="mode === 'page'"
        row="3"
        src="https://appassets.androidplatform.net/score-webview/index.html"
        @loadFinished="onPageLoaded"
      />
      <GridLayout v-else row="3">
        <!-- engraves the thumbnails, then goes away -->
        <AWebView
          v-if="!thumbnails.length"
          width="1"
          height="1"
          opacity="0"
          src="https://appassets.androidplatform.net/score-webview/index.html"
          @loadFinished="onThumbnailerLoaded"
        />
        <ListView :items="thumbnails" class="dev-list">
          <template #default="{ item }">
            <StackLayout>
              <Image :src="item" stretch="aspectFit" class="dev-thumb" />
            </StackLayout>
          </template>
        </ListView>
      </GridLayout>
    </GridLayout>
  </Page>
</template>
