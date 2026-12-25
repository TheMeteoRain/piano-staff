<script setup lang="ts">
// Asks before the account is deleted, with what goes and what stays.
import { ref, watch } from 'vue'
import type { Account } from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

const props = defineProps<{ account: Account }>()
const emit = defineEmits<{ deleted: [] }>()
const open = defineModel<boolean>('open', { required: true })

// kept while the dialog closes: by then nobody is signed in
const email = ref('')
const state = ref<'asks' | 'deletes' | 'failed'>('asks')
watch(open, (now) => {
  if (!now) return
  email.value = props.account.user()?.email ?? ''
  state.value = 'asks'
})
async function remove() {
  state.value = 'deletes'
  try {
    await props.account.deleteAccount()
    open.value = false
    emit('deleted')
  } catch {
    state.value = 'failed'
  }
}
</script>

<template>
  <Dialog
    v-model:open="open"
    title="Delete your account?"
    :width="480"
    :required="state === 'deletes'"
  >
    <p class="wrap-anywhere text-ink-2">
      This deletes the account of
      <b class="font-semibold text-ink">{{ email }}</b> and the pieces,
      collections and practice synced to it. It can’t be undone.
    </p>
    <p class="mt-3 text-ink-2">
      The music on your devices stays there. They are all signed out.
    </p>
    <p
      v-if="state === 'failed'"
      role="alert"
      class="mt-3 font-semibold text-warn"
    >
      Your account couldn’t be deleted. Check your connection and try again.
    </p>
    <template #footer>
      <Button
        kind="ghost"
        label="Cancel"
        :disabled="state === 'deletes'"
        @press="open = false"
      />
      <Button
        label="Delete account"
        kind="warn"
        :loading="state === 'deletes'"
        @press="remove"
      />
    </template>
  </Dialog>
</template>
