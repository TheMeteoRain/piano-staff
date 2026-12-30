<script setup lang="ts">
// The settings of the drill being played, from the cog in its bar: a bottom
// sheet with the rows of Settings that change that kind of drill. The round
// waits while it is open.
import { computed, type Ref } from 'nativescript-vue'
import { PREFERENCE_RANGES, SETTINGS, type DrillKind } from '@piano-staff/core'
import { usePreference } from '@/shared/lib/preferences'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Stepper } from '@/shared/ui/stepper'
import { Switch } from '@/shared/ui/switch'

const props = defineProps<{ kind: DrillKind }>()
const open = defineModel<boolean>('open', { required: true })

const roundLength = usePreference('roundLength')
const weightMisses = usePreference('weightMisses')
const ownPace = usePreference('ownPace')
const travel = usePreference('noteTravelSeconds')
const wait = usePreference('noteWaitSeconds')
const answerTime = usePreference('noteAnswerSeconds')
const noteSounds = usePreference('noteSounds')

/** One setting: a number to step through, or a switch (`on`). */
interface Row {
  id: string
  number?: Ref<number>
  min?: number
  max?: number
  step?: number
  seconds?: (n: number) => string
  on?: Ref<boolean>
  off?: boolean
}
const seconds = (n: number) => `${n} s`
const rows = computed(() => {
  const notes = props.kind === 'notes'
  const R = PREFERENCE_RANGES
  const list: Row[] = [
    { id: 'round-length', number: roundLength, ...R.roundLength, step: 5 },
    { id: 'ask-my-misses-more-often', on: weightMisses },
    ...(notes
      ? [
          { id: 'answer-at-your-own-pace', on: ownPace },
          {
            id: 'note-travel-time',
            number: travel,
            ...R.noteTravelSeconds,
            seconds,
          },
          // with own pace there is no wait and no time limit to set
          {
            id: 'wait-between-notes',
            number: wait,
            ...R.noteWaitSeconds,
            seconds,
            off: ownPace.value,
          },
        ]
      : []),
    {
      id: 'time-to-answer',
      number: answerTime,
      ...R.noteAnswerSeconds,
      seconds,
      off: notes && ownPace.value,
    },
    // a key signature has no sound
    ...(props.kind === 'keys' ? [] : [{ id: 'note-sounds', on: noteSounds }]),
  ]
  return list.map((r) => ({
    ...r,
    text: SETTINGS.find((s) => s.id === r.id)!,
  }))
})
</script>

<template>
  <BottomSheet v-model:open="open" title="Exercise settings">
    <ScrollView>
      <StackLayout>
        <GridLayout
          v-for="(r, i) in rows"
          :key="r.id"
          columns="*, auto"
          :class="[
            'drill-set',
            { 'drill-set-next': i > 0, 'drill-set-off': r.off },
          ]"
        >
          <StackLayout col="0" class="drill-set-text">
            <Label
              :text="r.text.label"
              textWrap="true"
              class="drill-set-label"
            />
            <Label
              v-if="r.text.help"
              :text="r.text.help"
              textWrap="true"
              class="drill-set-help"
            />
          </StackLayout>
          <Stepper
            v-if="r.number"
            col="1"
            :modelValue="r.number.value"
            :min="r.min!"
            :max="r.max!"
            :step="r.step ?? 1"
            :format="r.seconds"
            :isUserInteractionEnabled="!r.off"
            verticalAlignment="center"
            @update:modelValue="r.number!.value = $event"
          />
          <Switch
            v-else
            col="1"
            :modelValue="r.on!.value"
            :accessibilityLabel="r.text.label"
            :testID="`drill-${r.id}`"
            verticalAlignment="center"
            @update:modelValue="r.on!.value = $event"
          />
        </GridLayout>
        <Label
          text="Round length and your misses count from the next round."
          textWrap="true"
          class="drill-set-help drill-set-note"
        />
      </StackLayout>
    </ScrollView>
  </BottomSheet>
</template>

<style>
.drill-set {
  padding: 8 0;
}
.drill-set-next {
  border-top-width: 1;
  border-color: var(--hair);
}
.drill-set-off {
  opacity: 0.4;
}
.drill-set-text {
  margin-right: 12;
  vertical-align: center;
}
.drill-set-label {
  font-size: 16;
  color: var(--ink);
}
.drill-set-help {
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
.drill-set-note {
  margin-top: 8;
}
</style>
