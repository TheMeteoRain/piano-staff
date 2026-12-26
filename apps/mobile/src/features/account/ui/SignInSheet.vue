<script setup lang="ts">
// The app's sign-in sheet, shown by the shell over whatever page asked for it.
// People come back from Google signed in, with an account to connect it to, or
// refused: the last two open it again.
import { onUnmounted, ref, shallowRef, watch } from 'nativescript-vue'
import {
  AccountError,
  type AccountLink,
  type AccountStep,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import AccountSheet from './AccountSheet.vue'
import { asked, closed } from '../model/sign-in'

const { account } = useAdapters()
const name = usePreference('profileName')

const open = ref(false)
const step = ref<AccountStep>('sign-in')
const refused = shallowRef<AccountError>()
const link = shallowRef<AccountLink>()
function show(which: AccountStep, why?: AccountError) {
  refused.value = why
  step.value = which
  open.value = true
}
watch(asked, (way) => {
  if (!way) return
  asked.value = undefined
  show(way)
})
watch(open, (isOpen) => {
  // opened again right away when back from Google with more to do
  if (!isOpen) setTimeout(() => open.value || closed())
})
function entered() {
  name.value ||= account.user()?.name ?? ''
  open.value = false
  closed()
}

onUnmounted(
  account.onReturn((end) => {
    if (end.is === 'signed-in') return entered()
    // the sheet it left from may still be open
    open.value = false
    setTimeout(() => {
      if (end.is === 'refused')
        return show('sign-in', new AccountError(end.why))
      link.value = end
      show('link')
    })
  }),
)
</script>

<template>
  <AccountSheet
    v-model:open="open"
    v-model:step="step"
    :refused="refused"
    :link="link"
    @entered="entered"
  />
</template>
