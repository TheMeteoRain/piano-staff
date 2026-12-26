<script setup lang="ts">
// About this score, from More in practice: all that is known of it, a row
// each, with "–" for what isn't. Its details are corrected in the Library.
import { shallowRef, watch } from 'nativescript-vue'
import { Screen } from '@nativescript/core'
import {
  collectionNames,
  pieceFacts,
  type Fact,
  type Piece,
} from '@piano-staff/core'
import { pieceFile, readScoreFile } from '@piano-staff/core/score-edit'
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
  const { piece, durationMs } = props
  await props.keep()
  const [read, record, collections] = await Promise.all([
    pieceFile(piece, adapters)
      .then((file) => (file ? readScoreFile(file, adapters.exporter) : {}))
      .catch(() => ({})),
    adapters.practice.get(piece.id),
    adapters.collections.list(),
  ])
  facts.value = pieceFacts(piece, {
    record,
    read: { ...read, durationMs },
    collections: collectionNames(collections, piece.id),
  })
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
      <StackLayout>
        <GridLayout
          v-for="(fact, i) in facts"
          :key="fact.term"
          columns="120, *"
          :class="['about-row', { 'about-next': i > 0 }]"
          accessible="true"
          :accessibilityLabel="`${fact.term}: ${fact.value === '–' ? 'not known' : fact.value}`"
        >
          <Label col="0" :text="fact.term" class="about-term" />
          <Label
            col="1"
            :text="fact.value"
            textWrap="true"
            class="about-value"
          />
        </GridLayout>
      </StackLayout>
    </ScrollView>
  </BottomSheet>
</template>

<style>
.about-row {
  padding: 10 0;
}
.about-next {
  border-top-width: 1;
  border-color: var(--hair);
}
.about-term {
  font-size: 14;
  color: var(--ink-2);
}
.about-value {
  font-size: 15;
  color: var(--ink);
}
</style>
