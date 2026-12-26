<script setup lang="ts">
// About this score, from More in practice: all that is known of it, a row
// each, with "–" for what isn't. Its details are corrected in the Library.
import { shallowRef, watch } from 'nativescript-vue'
import { Screen } from '@nativescript/core'
import type { Fact, Piece } from '@piano-staff/core'
import { FactList, loadFacts } from '@/entities/piece'
import { useAdapters } from '@/shared/adapters'
import { BottomSheet } from '@/shared/ui/bottom-sheet'

const props = defineProps<{
  piece: Piece
  durationMs?: number
  /** keeps the practice so far, so the list has it */
  keep: () => Promise<void>
}>()
const open = defineModel<boolean>('open', { required: true })
const adapters = useAdapters()
const facts = shallowRef<Fact[]>([])
const HEIGHT = Screen.mainScreen.heightDIPs * 0.65

async function list() {
  await props.keep()
  facts.value = await loadFacts(props.piece, adapters, props.durationMs)
}
watch(open, (now) => {
  if (now)
    list().catch((error: unknown) =>
      console.warn('Could not list a score’s details', error),
    )
})
</script>

<template>
  <BottomSheet v-model:open="open" title="About this score">
    <ScrollView :height="HEIGHT">
      <FactList :facts="facts" />
    </ScrollView>
  </BottomSheet>
</template>
