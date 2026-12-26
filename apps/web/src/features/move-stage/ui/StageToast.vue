<script setup lang="ts">
// The message after moving pieces between stages: "Minuet in G moved to
// Done" with Undo (also after adding pieces to a collection and after
// deleting). It goes when the learner leaves the page it was about.
import { onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Notice } from '@/shared/ui/notice'
import { TOAST_MS, useStageToast } from '../model/stage'

// `wait`: nothing shows yet, another message may take its place
const { wait } = defineProps<{ wait?: boolean }>()
const toast = useStageToast()
const route = useRoute()
const over = () => (toast.value = undefined)
watch(() => route.matched.at(-1)?.components?.default, over)
onBeforeUnmount(over)
</script>

<template>
  <Notice
    :id="wait ? undefined : toast?.key"
    data-testid="stage-toast"
    :message="wait ? undefined : toast?.message"
    :icon="toast?.icon ?? 'folder-input'"
    :ms="TOAST_MS"
    @over="over"
  >
    <button type="button" @click="toast?.undo()">Undo</button>
  </Notice>
</template>
