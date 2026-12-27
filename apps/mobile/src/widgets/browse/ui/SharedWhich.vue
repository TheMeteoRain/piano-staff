<script setup lang="ts">
// Which score of a piece in Shared is picked: its level, and what it is; with
// several, a row that opens them all in a sheet with a search by level or name.
import { computed, ref, watch } from 'nativescript-vue'
import { LEVELS, type SharedPiece, type SharedVersion } from '@piano-staff/core'
import { wordsIn } from '@/shared/lib/words-in'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'
import { SearchField } from '@/shared/ui/search-field'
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
    props.piece.keys?.[0],
    props.piece.time,
    versions.value.length > 1 &&
      `${versions.value.indexOf(version.value) + 1} of ${versions.value.length} versions`,
  ]
    .filter(Boolean)
    .join(' · '),
)
const looking = ref('')
watch(open, () => (looking.value = ''))
const listed = computed(() => {
  const matches = wordsIn(looking.value)
  return versions.value.filter((v) => matches(name(v)))
})
const ROW = 58
const height = computed(() => Math.min(versions.value.length * ROW, 330))
function pick(v: SharedVersion) {
  open.value = false
  props.shared.pick(props.piece, v.id)
}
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
    <BottomSheet v-model:open="open" title="Versions">
      <SearchField v-model="looking" placeholder="Find a level or name" />
      <ScrollView :height="height" class="which-list">
        <StackLayout>
          <GridLayout
            v-for="v in listed"
            :key="v.id"
            columns="*, 30"
            :height="ROW"
            accessible="true"
            accessibilityRole="radioButton"
            :accessibilityLabel="`${name(v)}, ${measures(v)}`"
            :accessibilityState="v.id === version.id ? 'checked' : 'unchecked'"
            @tap="pick(v)"
          >
            <StackLayout class="which-text">
              <Label :text="name(v)" maxLines="1" class="which-name" />
              <Label :text="measures(v)" class="which-facts" />
            </StackLayout>
            <Icon v-if="v.id === version.id" col="1" name="check" :size="18" class="which-chosen" />
          </GridLayout>
          <Label v-if="listed.length === 0" text="No matches" class="which-none" />
        </StackLayout>
      </ScrollView>
    </BottomSheet>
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
.which-list {
  margin-top: 8;
}
.which-chosen {
  horizontal-align: right;
  vertical-align: center;
  color: var(--accent);
}
.which-none {
  padding: 12 0;
  font-size: 13;
  color: var(--ink-2);
}
.which-more {
  vertical-align: center;
  color: var(--ink-2);
}
</style>
