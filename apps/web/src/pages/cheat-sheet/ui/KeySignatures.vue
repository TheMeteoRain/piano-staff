<script setup lang="ts">
// The key signatures sheet: every key. C alone, then Sharps and Flats as two
// columns, each its title, the order its accidentals are written in, then
// its keys, rows pairing the same number of accidentals (one column on
// phone: the sharps, then the flats).
// Pressing a key plays its major tonic chord, then 600ms later the relative
// minor's, lighting each name while it sounds; silently with Sound off.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { KEY_SIGNATURES, type KeySignature } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { Panel } from '@/shared/ui/panel'
import KeyCard from './KeyCard.vue'

const [none, ...keyed] = KEY_SIGNATURES
const SIDES = [
  {
    label: 'Sharps',
    letters: 'F C G D A E B',
    keys: keyed.filter((k) => k.key.accidentals > 0),
  },
  {
    label: 'Flats',
    letters: 'B E A D G C F',
    keys: keyed.filter((k) => k.key.accidentals < 0),
  },
]

const { noteSound, preferences } = useAdapters()
const sounds = preferences.get('noteSounds')
onMounted(() => {
  if (sounds)
    noteSound.load().catch((error) => {
      // the names still light without the piano
      console.warn('Could not load the piano', error)
    })
})

const lit = ref<{ key: string; name: 'major' | 'minor' }>()
let timers: ReturnType<typeof setTimeout>[] = []
const stop = () => {
  timers.forEach(clearTimeout)
  timers = []
}
onBeforeUnmount(stop)

function hear(k: KeySignature) {
  stop()
  const sound = (name: 'major' | 'minor') => {
    lit.value = { key: k.key.id, name }
    if (sounds) noteSound.play(k.chords[name === 'major' ? 0 : 1])
  }
  sound('major')
  timers.push(
    setTimeout(() => sound('minor'), 600),
    setTimeout(() => (lit.value = undefined), 1200),
  )
}
const litName = (k: KeySignature) =>
  lit.value?.key === k.key.id ? lit.value.name : undefined
</script>

<template>
  <div class="grid gap-3 @rail/shell:grid-cols-2">
    <h2 class="text-section @rail/shell:col-span-2">No sharps or flats</h2>
    <KeyCard :k="none!" :lit="litName(none!)" @hear="hear(none!)" />
    <template v-for="(side, col) in SIDES" :key="side.label">
      <h2
        class="mt-3 text-section @rail/shell:row-start-3"
        :class="col ? '@rail/shell:col-start-2' : '@rail/shell:col-start-1'"
      >
        {{ side.label }}
      </h2>
      <Panel
        class="flex items-center gap-3.5 px-[18px] py-3 @rail/shell:row-start-4"
        :class="col ? '@rail/shell:col-start-2' : '@rail/shell:col-start-1'"
      >
        <span class="sr-only"
          >Order of {{ side.label.toLowerCase() }}: {{ side.letters }}</span
        >
        <span class="text-meta font-semibold text-ink-2" aria-hidden="true"
          >Order of {{ side.label.toLowerCase() }}</span
        >
        <span
          class="flex gap-3.5 text-[17px] font-bold text-ink"
          aria-hidden="true"
        >
          <span v-for="letter in side.letters.split(' ')" :key="letter">{{
            letter
          }}</span>
        </span>
      </Panel>
      <KeyCard
        v-for="(k, i) in side.keys"
        :key="k.key.id"
        :k="k"
        :lit="litName(k)"
        :style="{ '--row': i + 5 }"
        class="@rail/shell:row-start-(--row)"
        :class="col ? '@rail/shell:col-start-2' : '@rail/shell:col-start-1'"
        @hear="hear(k)"
      />
    </template>
  </div>
</template>
