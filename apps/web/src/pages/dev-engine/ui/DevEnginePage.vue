<script setup lang="ts">
// Developer page for the music engine: load a score, see a page, play it.
// End-to-end tests drive it until the practice screen exists.
import { onUnmounted, ref } from 'vue'
import type { Layout, LoadedScore, Part } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'

const { notation, player } = useAdapters()
const score = ref<LoadedScore>()
const svg = ref('')
const error = ref('')
const ready = ref(false)
const layout = ref<Layout>('page')
const position = ref(0)
const loopBars = ref('')
const muted = ref<Record<Part, boolean>>({ rh: false, lh: false, other: false })
const metronome = ref(false)
const loopRange = ref('')

let frame = 0
const tick = () => {
  position.value = Math.round(player.position())
  frame = requestAnimationFrame(tick)
}
frame = requestAnimationFrame(tick)
onUnmounted(() => {
  cancelAnimationFrame(frame)
  player.stop()
})

// Scores to try on a device that has none: OpenScore songs (CC0) and piano
// pieces from the musetrainer library on GitHub, which allows cross-origin fetch.
const RAW = 'https://raw.githubusercontent.com'
const TEST_SCORES = [
  {
    name: 'Schumann: Venetianische Lieder II',
    url: `${RAW}/OpenScore/Lieder/main/scores/Schumann%2C_Robert/Myrthen%2C_Op.25/18_Zwei_venetianische_Lieder_II_%28Wenn_durch_die_Piazza%29/lc6969398.mxl`,
  },
  {
    name: 'Schumann: Dichterliebe 4',
    url: `${RAW}/OpenScore/Lieder/main/scores/Schumann%2C_Robert/Dichterliebe%2C_Op.48/04_Wenn_ich_in_deine_Augen_seh%E2%80%99/lc4978368.mxl`,
  },
  {
    name: 'Brahms: Scheiden und Meiden',
    url: `${RAW}/OpenScore/Lieder/main/scores/Brahms%2C_Johannes/5_Poems%2C_Op.19/2_Scheiden_und_Meiden/lc5069028.mxl`,
  },
  {
    name: 'Satie: Gymnopédie No. 1',
    url: `${RAW}/musetrainer/library/master/scores/Erik_Satie_-_Gymnopedie_No.1.mxl`,
  },
  {
    name: 'Beethoven: Für Elise',
    url: `${RAW}/musetrainer/library/master/scores/Fur_Elise.mxl`,
  },
  {
    name: 'Bach: Minuet in G',
    url: `${RAW}/musetrainer/library/master/scores/Bach_Minuet_in_G_Major_BWV_Anh._114.mxl`,
  },
]

async function openUrl(url: string) {
  await load(async () => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Download failed (${res.status})`)
    return res.arrayBuffer()
  })
}

async function open(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) await load(() => file.arrayBuffer())
}

async function load(read: () => Promise<ArrayBuffer>) {
  error.value = ''
  ready.value = false
  try {
    score.value = await notation.load(await read())
    svg.value = await notation.page(1, layout.value)
    await player.load(score.value.playback)
    ready.value = true
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}

async function setLayout(next: Layout) {
  layout.value = next
  svg.value = await notation.page(1, next)
}

function applyLoop() {
  const measures = score.value?.playback.measures ?? []
  const [from, to] = loopBars.value.split('-').map(Number)
  const start = measures.find((m) => m.index === from)
  // a loop runs to the start of the bar after the last one
  const end = measures.find((m) => m.index === (to ?? from)! + 1)
  const range = start
    ? {
        startMs: start.startMs,
        endMs: end?.startMs ?? score.value!.playback.durationMs,
      }
    : null
  player.setLoop(range)
  loopRange.value = range
    ? `${Math.round(range.startMs)}-${Math.round(range.endMs)}`
    : ''
  if (range) player.play(range.startMs)
}

function toggleMute(part: Part) {
  muted.value[part] = !muted.value[part]
  player.setMuted(part, muted.value[part])
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <h1 class="text-display">Engine</h1>
    <input
      type="file"
      accept=".mxl,.musicxml,.xml,.mei"
      data-testid="file"
      @change="open"
    />
    <div class="flex flex-wrap gap-2">
      <span>Test scores:</span>
      <button
        v-for="t in TEST_SCORES"
        :key="t.url"
        class="underline"
        @click="openUrl(t.url)"
      >
        {{ t.name }}
      </button>
    </div>
    <p v-if="error" data-testid="error" class="text-warn">{{ error }}</p>
    <template v-if="score">
      <p data-testid="title">{{ score.title }} · {{ score.composer }}</p>
      <p v-if="ready" data-testid="ready">Ready to play</p>
      <p data-testid="facts">
        {{ score.pageCount }} pages · {{ score.playback.measures.length }} bars
        · {{ score.playback.notes.length }} notes
      </p>
      <div class="flex flex-wrap gap-2">
        <button data-testid="play" @click="player.play()">Play</button>
        <button data-testid="pause" @click="player.pause()">Pause</button>
        <button data-testid="stop" @click="player.stop()">Stop</button>
        <select
          data-testid="tempo"
          @change="
            player.setTempo(Number(($event.target as HTMLSelectElement).value))
          "
        >
          <option value="1">100%</option>
          <option value="0.5">50%</option>
        </select>
        <input
          v-model="loopBars"
          data-testid="loop"
          placeholder="bars, e.g. 3-4"
        />
        <button data-testid="apply-loop" @click="applyLoop">Loop</button>
        <button
          v-for="part in ['rh', 'lh', 'other'] as Part[]"
          :key="part"
          :data-testid="`mute-${part}`"
          @click="toggleMute(part)"
        >
          {{ muted[part] ? 'Unmute' : 'Mute' }} {{ part }}
        </button>
        <button
          data-testid="metronome"
          @click="player.setMetronome((metronome = !metronome) ? 'beat' : 'off')"
        >
          Metronome {{ metronome ? 'on' : 'off' }}
        </button>
        <button
          data-testid="continuous"
          @click="setLayout(layout === 'page' ? 'continuous' : 'page')"
        >
          {{ layout }}
        </button>
      </div>
      <p>
        Position <span data-testid="position">{{ position }}</span> ms
        <span v-if="loopRange"
          >· loop <span data-testid="loop-range">{{ loopRange }}</span> ms</span
        >
      </p>
      <!-- eslint-disable-next-line vue/no-v-html -- SVG engraved by Verovio from the user's own file -->
      <div
        data-testid="page"
        class="max-w-4xl overflow-auto bg-white"
        v-html="svg"
      />
    </template>
  </div>
</template>
