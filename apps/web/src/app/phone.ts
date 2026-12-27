// The score editor inside the phone app (apps/mobile, pages/editor), which
// shows this page in a WebView (vite build --mode phone). Scores, practice
// places and settings are the phone's own: calls to those ports go to it as
// messages and it answers through window.phone.
import './style.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  pack,
  stringPreferences,
  unpack,
  type MidiNoteEvent,
  type PreferenceKey,
} from '@piano-staff/core'
import {
  browserScoreExporter,
  smplrNoteSound,
  smplrPlayer,
  workerNotationRenderer,
} from '@piano-staff/platform-web'
import { EditorPage } from '@/pages/editor'
import { adaptersKey, type Adapters } from '@/shared/adapters'
import PhoneShell from './ui/PhoneShell.vue'

/** What the phone opens the editor with. */
export interface PhoneStart {
  /** a piece's id, or "new" */
  piece: string
  measure?: string
  dark: boolean
  midi: boolean
  preferences: [key: PreferenceKey, value: string][]
}

declare global {
  interface Window {
    phone: {
      start(start: string): void
      answer(id: number, ok: boolean, value: string): void
      note(event: MidiNoteEvent): void
      devices(names: string[]): void
      back(): void
    }
    nsWebViewBridge?: { emit(name: string, data?: unknown): void }
  }
}

const waiting = new Map<
  number,
  { resolve: (value: never) => void; reject: (error: Error) => void }
>()
let asked = 0
/** Calls a port's method on the phone. */
async function call<T>(port: string, method: string, ...args: unknown[]): Promise<T> {
  const sent = await pack(args)
  return new Promise<T>((resolve, reject) => {
    waiting.set(++asked, { resolve, reject })
    window.nsWebViewBridge?.emit('call', { id: asked, port, method, args: sent })
  })
}
const remote = <T extends object>(port: string) =>
  new Proxy({} as T, {
    get: (_, method) =>
      (...args: unknown[]) => call(port, String(method), ...args),
  })

// the samples are files: fetch cannot read file URLs, XHR can
const readFile = (url: string) =>
  new Promise<Response>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('GET', url)
    xhr.responseType = 'arraybuffer'
    xhr.onload = () => resolve(new Response(xhr.response as ArrayBuffer))
    xhr.onerror = () => reject(new Error(`Could not read ${url}`))
    xhr.send()
  })

let onNote: ((event: MidiNoteEvent) => void) | undefined
let onDevices: (() => void) | undefined
let keyboards: string[] = []

function open({ piece, measure, dark, midi, preferences }: PhoneStart) {
  const root = document.documentElement
  root.dataset.theme = dark ? 'dark' : 'light'
  const kept = new Map(preferences.map(([key, value]) => [`preferences.${key}`, value]))
  if (kept.get('preferences.whitePaper') === 'false') root.dataset.paper = 'match'

  const notation = workerNotationRenderer()
  // the samples the app ships for its own score page
  const piano = new URL('../score-webview/piano', location.href).href
  const adapters = {
    scores: remote('scores'),
    practice: remote('practice'),
    preferences: stringPreferences({
      get: (key) => kept.get(key),
      set(key, value) {
        kept.set(key, value)
        void call('preferences', 'set', key.replace('preferences.', ''), value)
      },
      remove: (key) => kept.delete(key),
    }),
    notation,
    player: smplrPlayer(piano, readFile),
    noteSound: smplrNoteSound(piano, readFile),
    midi: {
      supported: midi,
      async start(note, devices) {
        onNote = note
        onDevices = devices
        await call('midi', 'start')
      },
      stop: () => void call('midi', 'stop'),
      devices: () => keyboards,
    },
    exporter: {
      ...browserScoreExporter(notation),
      canShare: () => true,
      share: (file) => call('exporter', 'share', file),
      save: (file) => call('exporter', 'save', file),
      choosePlace: undefined,
    },
  } satisfies Partial<Adapters>

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/edit/:piece', name: 'edit-piece', component: EditorPage, meta: { fullscreen: true } },
      { path: '/', name: 'library', component: EditorPage },
      { path: '/practice/:piece', name: 'practice-piece', component: EditorPage },
      { path: '/:rest(.*)*', component: EditorPage },
    ],
  })
  // anywhere else is a screen of the phone's own
  router.beforeEach((to) => {
    if (to.name === 'edit-piece') return true
    if (to.name === 'practice-piece') void call('editor', 'open', to.params.piece)
    else void call('editor', 'leave')
    return false
  })
  const app = createApp(PhoneShell)
  // the editor uses no port besides these
  app.provide(adaptersKey, adapters as unknown as Adapters)
  app.use(createPinia())
  app.use(router)
  window.phone.back = () => void router.push('/')
  void router
    .push({ name: 'edit-piece', params: { piece }, query: { measure } })
    .then(() => app.mount('#app'))
}

window.phone = {
  start: (start) => open(JSON.parse(start) as PhoneStart),
  answer(id, ok, value) {
    const call = waiting.get(id)
    waiting.delete(id)
    if (ok) call?.resolve(unpack(value) as never)
    else call?.reject(new Error(value))
  },
  note: (event) => onNote?.(event),
  devices(names) {
    keyboards = names
    onDevices?.()
  },
  back() {},
}
