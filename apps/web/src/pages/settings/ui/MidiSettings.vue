<script setup lang="ts">
// Settings › MIDI keyboard: whether the app listens to a MIDI keyboard,
// the connected keyboards through the MidiInput port, and a check that
// shows the last note played. Where the browser has no Web MIDI, or MIDI
// access was refused, a row says so and what still works; the switch and
// the check stay visible but off. Turned off, the app never asks for MIDI
// access.
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { midiAnswer, spell } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import { tried } from '@/shared/lib/tried'
import { Icon } from '@/shared/ui/icon'
import { appleTouch } from '@/shared/lib/apple-touch'
import { Switch } from '@/shared/ui/switch'
import { SettingsRow, settingsView } from '@/shared/ui/settings-row'
import SettingsGroup from './SettingsGroup.vue'

const { midi } = useAdapters()
const view = inject(settingsView)!
const useMidi = usePreference('useMidi')
const listening = computed({
  get: () => midi.supported && useMidi.value,
  set: (on) => (useMidi.value = on),
})
const state = ref<'off' | 'starting' | 'ready' | 'refused' | 'unsupported'>(
  midi.supported ? 'off' : 'unsupported',
)
const devices = ref<string[]>([])
watch(devices, (now) => now.length && tried.add('midi'))
const lastNote = ref('')
let poll: ReturnType<typeof setInterval> | undefined

async function start() {
  state.value = 'starting'
  try {
    await midi.start((event) => {
      if (event.type === 'on') lastNote.value = spell(midiAnswer(event.pitch))
    })
  } catch {
    state.value = 'refused'
    return
  }
  if (!listening.value) return
  state.value = 'ready'
  devices.value = midi.devices()
  // shortcut: the port has no device-change event, so the list is read
  // again every second while Settings is open; add one if another screen
  // needs live device changes
  poll = setInterval(() => (devices.value = midi.devices()), 1000)
}
function stop() {
  clearInterval(poll)
  midi.stop()
  devices.value = []
  lastNote.value = ''
}
watch(
  listening,
  (on) => {
    if (!midi.supported) return
    if (on) void start()
    else {
      stop()
      state.value = 'off'
    }
  },
  { immediate: true },
)
onBeforeUnmount(stop)

const UNAVAILABLE = {
  unsupported: {
    title: appleTouch
      ? 'MIDI isn’t supported on iPad and iPhone'
      : 'MIDI isn’t supported in this browser',
    body: appleTouch
      ? 'No browser on an iPad or iPhone can connect to a MIDI keyboard. Chrome on a computer or an Android device can. Everything else works here, with the on-screen keys.'
      : 'This browser can’t connect to MIDI keyboards. Chrome, Edge and Firefox can. Everything else works here, with the on-screen keys.',
  },
  refused: {
    title: 'MIDI access is turned off',
    body: 'Allow MIDI for this site in the browser’s settings, then open Settings again. Everything else works with the on-screen keys.',
  },
} as const
</script>

<template>
  <SettingsGroup
    id="midi-keyboard"
    title="MIDI keyboard"
    :note="
      state === 'ready'
        ? 'Pair Bluetooth keyboards in your computer’s settings first.'
        : undefined
    "
    :phone-note="
      state === 'unsupported' || state === 'refused'
        ? UNAVAILABLE[state].body
        : 'Pair Bluetooth keyboards in your device’s settings first.'
    "
  >
    <SettingsRow id="use-a-midi-keyboard">
      <span
        v-if="state === 'unsupported'"
        class="text-control font-semibold whitespace-nowrap text-ink-2"
        >Not supported</span
      >
      <Switch
        v-else
        v-model="listening"
        aria-label="Use a MIDI keyboard"
      />
    </SettingsRow>
    <template
      v-if="
        (state === 'unsupported' || state === 'refused') && !view.searching()
      "
    >
      <!-- the row that would show the keyboard says why there is none; on
           phone the note under the group says why it isn't supported -->
      <div
        :class="[
          'py-3 @rail/shell:py-[11px]',
          state === 'unsupported' && 'hidden @rail/shell:block',
        ]"
      >
        <p
          v-if="state === 'refused'"
          class="text-[16px] text-ink-2 @rail/shell:hidden"
        >
          {{ UNAVAILABLE[state].title }}
        </p>
        <p
          class="hidden text-body leading-[19px] font-semibold text-ink @rail/shell:block"
        >
          {{ UNAVAILABLE[state].title }}
        </p>
        <p
          class="mt-[3px] hidden max-w-[540px] text-meta text-ink-2 @rail/shell:block"
        >
          {{ UNAVAILABLE[state].body }}
        </p>
      </div>
    </template>
    <template v-else-if="state !== 'off'">
      <SettingsRow
        v-for="name in devices"
        :key="name"
        :label="name"
        description="The keyboard in use"
      >
        <span
          class="flex items-center gap-1.5 text-control font-semibold text-ok"
        >
          <Icon name="check" :size="16" />Connected
        </span>
      </SettingsRow>
      <SettingsRow
        v-if="devices.length === 0"
        label="No keyboard connected"
        description="Plug one in by USB, or pair it over Bluetooth. Drills work with the on-screen keys meanwhile."
      >
        <span class="text-body text-ink-2 @rail/shell:hidden">None</span>
      </SettingsRow>
    </template>
    <SettingsRow id="check-the-connection" :dim="state !== 'ready'">
      <span
        role="status"
        class="inline-flex h-8 items-center gap-2 rounded-control bg-thumb px-2.5 text-meta text-ink-2"
      >
        Last note
        <span class="text-control font-bold text-ink">{{
          lastNote || '–'
        }}</span>
      </span>
    </SettingsRow>
  </SettingsGroup>
</template>
