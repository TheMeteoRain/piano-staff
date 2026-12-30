<script setup lang="ts">
// A bottom sheet (DESIGN.md, Player Bar and Tools): a modal page with a dim
// scrim and the sheet at the bottom; its content comes from the default
// slot. Bind it with `v-model:open`: the scrim, back and a pull
// down close it. With `onBack` a back button stands before the title, and
// Android's Back does the same.
import { useModal } from '../../lib/modal'
import SheetPage from './SheetPage.vue'

const props = defineProps<{
  open: boolean
  title?: string
  onBack?: () => void
}>()
const emit = defineEmits<{ 'update:open': [open: boolean] }>()
// over full screen on iOS (5), so the presenting screen shows under the scrim
useModal(props, emit, SheetPage, {
  fullscreen: true,
  ios: { presentationStyle: 5 },
})
</script>

<template>
  <!-- the sheet lives in its modal page; nothing shows in place -->
  <ContentView visibility="collapse" />
</template>
