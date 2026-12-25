<script setup lang="ts">
// Asked before an edited piece gets a newer score from Shared, as its edits
// can't go along. Keep mine, Close and Escape change nothing: the piece goes
// on saying Update available.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { useScoreUpdate } from '../model/score-update'

const { asking, update, updating, failed } = useScoreUpdate()
const open = computed({
  get: () => !!asking.value,
  set: (on) => {
    if (!on) asking.value = undefined
  },
})
// kept while the dialog closes
const title = ref('')
watch(asking, (now) => {
  if (now) title.value = now.piece.title
})
const wrong = computed(() => !!asking.value && failed.value === asking.value.piece.id)
async function take() {
  const { piece, changed } = asking.value!
  if (await update(piece, { changed, anyway: true })) asking.value = undefined
}
onBeforeUnmount(() => (asking.value = undefined))
</script>

<template>
  <Dialog v-model:open="open" title="Update and lose your edits?" :width="480">
    <p class="text-pretty">
      You have edited {{ title }}. Your edits belong to the score
      you have now and can’t be carried over to the new one.
    </p>
    <p v-if="wrong" role="alert" class="mt-3 font-semibold text-warn">
      It couldn’t be updated. Check your connection.
    </p>
    <template #footer>
      <Button kind="ghost" label="Keep mine" @press="open = false" />
      <Button
        :label="wrong ? 'Try again' : 'Update'"
        :loading="!!updating"
        @press="take"
      />
    </template>
  </Dialog>
</template>
