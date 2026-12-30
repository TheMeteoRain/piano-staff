<script setup lang="ts">
// Settings › MIDI keyboard: whether the app listens to a MIDI keyboard,
// the connected keyboards, and a check that
// shows the last note played. Where the browser has no Web MIDI, or MIDI
// access was refused, a row says so and what to do; the switch and
// the check stay visible but off. Turned off, the app never asks for MIDI
// access.
import { computed, inject } from 'vue'
import type { MidiKeyboard } from '@/shared/lib/midi-keyboard'
import { usePreference } from '@/shared/lib/preferences'
import { Icon } from '@/shared/ui/icon'
import { appleTouch } from '@/shared/lib/apple-touch'
import { MidiRefused } from '@/shared/ui/midi-refused'
import { Switch } from '@/shared/ui/switch'
import { SettingsRow, settingsView } from '@/shared/ui/settings-row'
import SettingsGroup from './SettingsGroup.vue'

const props = defineProps<{ midi: MidiKeyboard; lastNote: string }>()
const view = inject(settingsView)!
const { names: devices, refused } = props.midi
const listening = usePreference('useMidi')
const state = computed(() =>
  !props.midi.supported
    ? 'unsupported'
    : !listening.value
      ? 'off'
      : refused.value
        ? 'refused'
        : 'ready',
)

const UNSUPPORTED = {
  title: appleTouch
    ? 'MIDI isn’t supported on iPad and iPhone'
    : 'MIDI isn’t supported in this browser',
  body: appleTouch
    ? 'No browser on an iPad or iPhone can connect to a MIDI keyboard. Chrome on a computer or an Android device can. Everything else works here, with the on-screen keys.'
    : 'This browser can’t connect to MIDI keyboards. Chrome, Edge and Firefox can. Everything else works here, with the on-screen keys.',
}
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
      state === 'unsupported'
        ? UNSUPPORTED.body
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
    <template v-if="state === 'refused'">
      <MidiRefused v-if="!view.searching()" :midi="midi" />
    </template>
    <!-- on phone the note under the group says it -->
    <div
      v-else-if="state === 'unsupported' && !view.searching()"
      class="hidden py-[11px] @rail/shell:block"
    >
      <p class="text-body leading-[19px] font-semibold text-ink">
        {{ UNSUPPORTED.title }}
      </p>
      <p class="mt-[3px] max-w-[540px] text-meta text-ink-2">
        {{ UNSUPPORTED.body }}
      </p>
    </div>
    <template v-else-if="state === 'ready'">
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
