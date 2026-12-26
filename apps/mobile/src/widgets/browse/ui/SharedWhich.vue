<script setup lang="ts">
// Which score of a piece in Shared is picked: its level, and what it is; with
// several, a row that opens them all in a sheet.
import { computed, ref } from 'nativescript-vue'
import { LEVELS, type SharedPiece, type SharedVersion } from '@piano-staff/core'
import { ChoiceSheet } from '@/shared/ui/choice'
import { Icon } from '@/shared/ui/icon'
import type { SharedBrowsing } from '../model/shared'

const props = defineProps<{ piece: SharedPiece; shared: SharedBrowsing }>()
const open = ref(false)
const version = computed(() => props.shared.versionOf(props.piece))
const versions = computed(() => props.shared.choicesOf(props.piece))
const measures = (v: SharedVersion) => `${v.bars} ${v.bars === 1 ? 'measure' : 'measures'}`
const name = (v: SharedVersion) => [LEVELS[v.level], v.name].filter(Boolean).join(' · ')
const facts = computed(() =>
  [
    measures(version.value),
    versions.value.length > 1 &&
      `${versions.value.indexOf(version.value) + 1} of ${versions.value.length} versions`,
  ]
    .filter(Boolean)
    .join(' · '),
)
const choices = computed(() =>
  versions.value.map((v) => ({
    label: name(v),
    hint: measures(v),
    checked: v.id === version.value.id,
    run: () => props.shared.pick(props.piece, v.id),
  })),
)
</script>

<template>
  <GridLayout
    columns="*, auto"
    class="which"
    accessible="true"
    :accessibilityRole="versions.length > 1 ? 'button' : 'none'"
    :accessibilityLabel="`${versions.length > 1 ? 'Versions, ' : ''}${name(version)}, ${facts}`"
    @tap="versions.length > 1 && (open = true)"
  >
    <StackLayout class="which-text">
      <Label :text="name(version)" maxLines="1" class="which-name" />
      <Label :text="facts" maxLines="1" class="which-facts" />
    </StackLayout>
    <Icon v-if="versions.length > 1" col="1" name="chevron-down" :size="18" class="which-more" />
    <ChoiceSheet v-model:open="open" title="Versions" :items="choices" />
  </GridLayout>
</template>

<style>
.which {
  height: 56;
  margin-bottom: 12;
  padding: 6 14;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.which-text {
  vertical-align: center;
}
.which-name {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.which-facts {
  font-size: 13;
  color: var(--ink-2);
}
.which-more {
  vertical-align: center;
  color: var(--ink-2);
}
</style>
