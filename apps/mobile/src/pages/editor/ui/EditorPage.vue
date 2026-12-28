<script setup lang="ts">
// The score editor (DESIGN.md, Score editor): the web's own, in a WebView
// (apps/web, src/app/phone.ts). It reads and saves scores, practice places
// and settings through the phone's stores: its calls come here as messages.
// Android's back asks the page to leave, which asks first when something
// isn't saved. Sync waits while it is open, as on web.
import { onBeforeUnmount, onMounted } from 'nativescript-vue'
import { Application, type AndroidActivityBackPressedEventData } from '@nativescript/core'
import { DEFAULT_PREFERENCES, pack, unpack, type PreferenceKey } from '@piano-staff/core'
import { askedAgain } from '@/features/import-score'
import { useAdapters } from '@/shared/adapters'
import { editing } from '@/shared/lib/editing'
import { libraryChanges } from '@/shared/lib/library-changes'
import { activeTab, backToRoot, fullScreen, goBack, openPage, showTab, taskIn } from '@/shared/lib/navigation'
import { useNotationPaper } from '@/shared/lib/notation-paper'

const props = defineProps<{
  pieceId: string
  frame: string
  /** opens at this measure, as written; the first when left out */
  measure?: string
  /** the practice page is behind it */
  fromPractice?: boolean
  /** the collection it was opened from, for practice opened from here */
  collectionId?: string
}>()

const { scores, practice, preferences, exporter, midi } = useAdapters()
const { themeDark } = useNotationPaper()

let page: { executeJavaScript(script: string): Promise<unknown> } | undefined
const tell = (method: string, ...args: unknown[]) =>
  void page
    ?.executeJavaScript(
      `window.phone.${method}(${args.map((a) => JSON.stringify(a)).join(', ')})`,
    )
    .catch((error: unknown) => console.warn('The editor did not answer', error))

const PORTS: Record<string, Record<string, (...args: never[]) => unknown>> = {
  scores: scores as never,
  practice: practice as never,
  exporter: exporter as never,
  preferences: {
    // the page sends every value as text, as the stores keep it
    set(key: PreferenceKey, value: string) {
      const was = DEFAULT_PREFERENCES[key]
      preferences.set(
        key,
        (typeof was === 'string' ? value : JSON.parse(value)) as never,
      )
    },
  },
  midi: {
    async start() {
      const devices = () => tell('devices', midi.devices())
      await midi.start((note) => tell('note', note), devices)
      devices()
    },
    stop: () => midi.stop(),
  },
  editor: {
    leave: () => goBack(props.frame),
    // the Library opens Import for the piece
    importAgain(pieceId: string) {
      askedAgain.value = pieceId
      showTab('library')
      backToRoot('library')
    },
    // a score edited from practice is open there already
    open: (pieceId: string) =>
      props.fromPractice
        ? goBack(props.frame)
        : openPage('practice', props.frame, {
            props: { pieceId, frame: props.frame, collectionId: props.collectionId },
          }),
  },
}

async function onCall(e: {
  data: { id: number; port: string; method: string; args: string }
}) {
  const { id, port, method, args } = e.data
  try {
    const run = PORTS[port]![method]!
    const value = await run.apply(PORTS[port], unpack(args) as never[])
    tell('answer', id, true, await pack(value))
  } catch (error) {
    tell('answer', id, false, String(error))
  }
}

function onLoaded(e: { object: object }) {
  page = e.object as typeof page
  tell(
    'start',
    JSON.stringify({
      piece: props.pieceId,
      measure: props.measure,
      dark: themeDark.value,
      midi: midi.supported,
      preferences: (Object.keys(DEFAULT_PREFERENCES) as PreferenceKey[]).map(
        (key) => [key, String(preferences.get(key))],
      ),
    }),
  )
}

function onBack(e: AndroidActivityBackPressedEventData) {
  if (activeTab.value !== props.frame || !page) return
  e.cancel = true
  tell('back')
}
onMounted(() => Application.android?.on('activityBackPressed', onBack))

function onShown() {
  fullScreen.value = true
  taskIn.value = props.frame
  editing.value = true
}
function onLeft() {
  // before the page behind listens to the keyboard again
  midi.stop()
  taskIn.value = undefined
  editing.value = false
  libraryChanges.value++
}
onBeforeUnmount(() => {
  Application.android?.off('activityBackPressed', onBack)
  page = undefined
})
</script>

<template>
  <Page
    actionBarHidden="true"
    androidStatusBarBackground="transparent"
    @navigatedTo="onShown"
    @navigatedFrom="onLeft"
  >
    <GridLayout class="editor">
      <AWebView
        src="https://appassets.androidplatform.net/editor-webview/phone.html"
        :mediaPlaybackRequiresUserAction="false"
        scrollBarIndicatorVisible="false"
        backgroundColor="transparent"
        @loadFinished="onLoaded"
        @call="onCall"
      />
    </GridLayout>
  </Page>
</template>

<style>
.editor {
  background-color: var(--ground);
}
</style>
