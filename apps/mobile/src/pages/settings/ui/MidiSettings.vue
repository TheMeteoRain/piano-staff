<script setup lang="ts">
// Settings › MIDI keyboard, as on the web phone: whether the app listens to
// a MIDI keyboard, the connected keyboards, and a check that shows the last
// note played. On a phone without MIDI a row says so, and the switch and the
// check stay visible but off.
import { ref, watch } from 'nativescript-vue'
import { midiAnswer, spell, type SettingHighlight } from '@piano-staff/core'
import { useMidiKeyboard } from '@/shared/lib/midi-keyboard'
import { Icon } from '@/shared/ui/icon'
import { Switch } from '@/shared/ui/switch'
import { SettingsRow } from '@/shared/ui/settings-row'

type Row = { label: string; help?: string; highlight?: SettingHighlight }
defineProps<{
  /** a row's text, or undefined when the search leaves it out */
  row: (id: string) => Row | undefined
  searching: boolean
}>()

const lastNote = ref('')
const { supported, wanted, names } = useMidiKeyboard((event) => {
  if (event.type === 'on') lastNote.value = spell(midiAnswer(event.pitch))
})
watch(wanted, () => (lastNote.value = ''))
</script>

<template>
  <StackLayout>
    <Label text="MIDI keyboard" class="group-title" />
    <StackLayout class="group">
      <SettingsRow v-if="row('use-a-midi-keyboard')" :row="row('use-a-midi-keyboard')!">
        <Label v-if="!supported" text="Not supported" class="row-value" />
        <Switch
          v-else
          :model-value="wanted"
          accessibilityLabel="Use a MIDI keyboard"
          testID="use-a-midi-keyboard"
          @update:model-value="wanted = $event"
        />
      </SettingsRow>
      <template v-if="!searching">
        <SettingsRow
          v-if="!supported"
          :row="{ label: 'No MIDI on this phone' }"
          divider
        />
        <template v-else-if="wanted">
          <SettingsRow
            v-for="name in names"
            :key="name"
            :row="{ label: name }"
            divider
          >
            <Icon name="check" :size="16" class="midi-connected" />
            <Label text="Connected" class="midi-connected midi-connected-text" />
          </SettingsRow>
          <SettingsRow
            v-if="names.length === 0"
            :row="{ label: 'No keyboard connected' }"
            divider
          >
            <Label text="None" class="row-value" />
          </SettingsRow>
        </template>
      </template>
      <SettingsRow
        v-if="row('check-the-connection')"
        :row="row('check-the-connection')!"
        :divider="!searching || !!row('use-a-midi-keyboard')"
        :dim="!supported || !wanted"
      >
        <StackLayout
          orientation="horizontal"
          class="last-note"
          accessible="true"
          :accessibilityLabel="`Last note, ${lastNote || 'none'}`"
        >
          <Label text="Last note" class="last-note-label" />
          <Label :text="lastNote || '–'" class="last-note-value" />
        </StackLayout>
      </SettingsRow>
    </StackLayout>
    <Label
      v-if="!searching"
      :text="
        supported
          ? 'Plug the keyboard into the phone by USB. A Bluetooth keyboard shows here once a Bluetooth MIDI app has connected it.'
          : 'This phone can’t connect to MIDI keyboards. Everything else works here, with the on-screen keys.'
      "
      textWrap="true"
      class="group-note"
    />
  </StackLayout>
</template>

<style>
.midi-connected {
  color: var(--ok);
  vertical-align: center;
}
.midi-connected-text {
  margin-left: 6;
  font-family: Figtree-SemiBold;
  font-size: 14;
}
.last-note {
  height: 32;
  padding: 0 10;
  border-radius: 8;
  background-color: var(--thumb);
}
.last-note-label {
  font-size: 13;
  color: var(--ink-2);
  vertical-align: center;
}
.last-note-value {
  margin-left: 8;
  font-family: Figtree-Bold;
  font-size: 14;
  color: var(--ink);
  vertical-align: center;
}
</style>
