<script setup lang="ts">
// The key signatures sheet, as on the web phone: C alone, then the sharps
// and the flats, each its title, the order its accidentals are written in,
// then its keys. A tap on a key plays its major tonic chord, then 600ms
// later the relative minor's, lighting each name while it sounds; silently
// with Note sounds off.
import { onBeforeUnmount, ref } from 'nativescript-vue'
import { KEY_SIGNATURES, type KeySignature } from '@piano-staff/core'
import { useNoteSound } from '@/shared/lib/note-sound'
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

const { play } = useNoteSound()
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
    play(k.chords[name === 'major' ? 0 : 1]!)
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
  <StackLayout>
    <Label text="No sharps or flats" class="keys-section" />
    <KeyCard :k="none!" :lit="litName(none!)" @hear="hear(none!)" />
    <StackLayout v-for="side in SIDES" :key="side.label">
      <Label :text="side.label" class="keys-section keys-section-gap" />
      <Panel
        class="keys-order"
        accessible="true"
        :accessibilityLabel="`Order of ${side.label.toLowerCase()}: ${side.letters}`"
      >
        <GridLayout columns="auto, *">
          <Label
            col="0"
            :text="`Order of ${side.label.toLowerCase()}`"
            class="keys-order-label"
          />
          <Label col="1" :text="side.letters" class="keys-order-letters" />
        </GridLayout>
      </Panel>
      <KeyCard
        v-for="k in side.keys"
        :key="k.key.id"
        :k="k"
        :lit="litName(k)"
        @hear="hear(k)"
      />
    </StackLayout>
  </StackLayout>
</template>

<style>
.keys-section {
  margin-bottom: 12;
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
}
.keys-section-gap {
  margin-top: 24;
}
.keys-order {
  margin-bottom: 12;
  padding: 12 18;
}
.keys-order-label {
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.keys-order-letters {
  margin-left: 14;
  vertical-align: center;
  font-family: Figtree-Bold;
  font-size: 17;
  letter-spacing: 0.3;
  color: var(--ink);
}
</style>
