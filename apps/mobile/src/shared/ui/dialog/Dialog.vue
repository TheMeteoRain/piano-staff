<script setup lang="ts">
// A dialog. On phone it is a full-screen modal page with the title and a
// close button; its content comes from the default slot. Bind it with
// `v-model:open`: closing it from inside sets `open` to false.
import { useModal } from '../../lib/modal'
import DialogPage from './DialogPage.vue'

const props = defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ 'update:open': [open: boolean] }>()
useModal(props, emit, DialogPage, { fullscreen: true })
</script>

<template>
  <!-- the dialog lives in its modal page; nothing shows in place -->
  <ContentView visibility="collapse" />
</template>
