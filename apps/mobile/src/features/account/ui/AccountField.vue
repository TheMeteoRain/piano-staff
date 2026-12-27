<script setup lang="ts">
// One field of the account sheet, or of Edit profile's: its label, the field, and under it what is
// wrong with it or else a hint. A password can be shown.
import { ref, watch } from 'nativescript-vue'
import type {
  EventData,
  PropertyChangeData,
  TextField,
} from '@nativescript/core'
import { Button } from '@/shared/ui/button'

const props = defineProps<{
  label: string
  /** what Android's password manager fills in here */
  autofill?: string
  password?: boolean
  keyboard?: 'email' | 'number'
  /** takes focus as it shows, so the keyboard comes up */
  first?: boolean
  maxLength?: number
  problem?: string
  hint?: string
}>()
const value = defineModel<string>({ required: true })
const emit = defineEmits<{ enter: [] }>()
const shown = ref(false)

let field: TextField | undefined
// refused: back in the field to change it
watch(
  () => props.problem,
  (problem) => problem && setTimeout(() => field?.focus(), 150),
)
function onLoaded(e: EventData) {
  field = e.object as TextField
  if (__ANDROID__ && props.autofill && android.os.Build.VERSION.SDK_INT >= 26)
    (field.android as android.view.View).setAutofillHints([props.autofill])
  if (props.first) setTimeout(() => field?.focus(), 150)
}
</script>

<template>
  <StackLayout class="account-field">
    <Label :text="label" class="account-field-label" />
    <GridLayout columns="*, auto">
      <TextField
        col="0"
        colSpan="2"
        :text="value"
        :secure="password && !shown"
        :keyboardType="keyboard"
        :maxLength="maxLength"
        :autocorrect="false"
        :autocapitalizationType="keyboard || password ? 'none' : 'words'"
        returnKeyType="done"
        :accessibilityLabel="label"
        :class="['account-input', { invalid: !!problem, secret: password }]"
        @loaded="onLoaded"
        @textChange="(e: PropertyChangeData) => (value = String(e.value))"
        @returnPress="emit('enter')"
      />
      <Button
        v-if="password"
        col="1"
        kind="icon-plain"
        :icon="shown ? 'eye-off' : 'eye'"
        :label="shown ? 'Hide password' : 'Show password'"
        verticalAlignment="center"
        @press="shown = !shown"
      />
    </GridLayout>
    <Label
      v-if="problem"
      :text="problem"
      textWrap="true"
      accessibilityLiveRegion="1"
      class="account-problem"
    />
    <Label v-else-if="hint" :text="hint" textWrap="true" class="account-hint" />
  </StackLayout>
</template>

<style>
.account-field {
  margin-bottom: 16;
}
.account-field-label {
  margin-bottom: 6;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.account-input {
  height: 48;
  padding: 0 14;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--card);
  font-family: Figtree-Medium;
  font-size: 16;
  color: var(--ink);
}
.account-input.secret {
  padding-right: 52;
}
.account-input:focus {
  border-color: var(--accent);
}
.account-input.invalid {
  border-color: var(--warn);
}
.account-hint {
  margin-top: 8;
  font-size: 13;
  color: var(--ink-2);
}
.account-problem {
  margin-top: 8;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--warn);
}
</style>
