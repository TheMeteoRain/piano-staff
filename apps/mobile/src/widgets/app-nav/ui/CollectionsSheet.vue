<script setup lang="ts">
// The Collections tab's sheet, as on the web phone: the starred collections,
// in the order they were starred, each with how many scores it holds; then
// All collections (the Collections screen) and New collection…. With none
// starred, a line says how to keep one here. Picking a row closes the sheet.
import { computed, ref, watch } from 'nativescript-vue'
import {
  collectionPieces,
  scoreCount,
  starredCollections,
  type Collection,
  type Piece,
} from '@piano-staff/core'
import {
  openCollection,
  openNewCollection,
  useCollections,
} from '@/features/collections'
import { useAdapters } from '@/shared/adapters'
import { activeTab, backToRoot } from '@/shared/lib/navigation'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'

const open = defineModel<boolean>('open', { required: true })

const { list: collections } = useCollections()
const starred = computed(() => starredCollections(collections.value))
// the pieces in the library, so a row counts only the scores still there
const { scores } = useAdapters()
const pieces = ref<Piece[]>([])
watch(open, async (now) => {
  if (now) pieces.value = await scores.list()
})

function pick(c: Collection) {
  open.value = false
  openCollection(c.id)
}
function all() {
  open.value = false
  activeTab.value = 'collections'
  backToRoot('collections')
}
function newCollection() {
  open.value = false
  openNewCollection()
}
</script>

<template>
  <BottomSheet v-model:open="open" title="Collections">
    <StackLayout>
      <template v-if="starred.length">
        <Label text="Starred" class="cs-heading" />
        <GridLayout
          v-for="(c, i) in starred"
          :key="c.id"
          columns="36, *, auto"
          :class="['cs-row', { 'cs-divider': i > 0 }]"
          accessible="true"
          accessibilityRole="button"
          :accessibilityLabel="`${c.name}, ${scoreCount(collectionPieces(c, pieces).length)}`"
          @tap="pick(c)"
        >
          <GridLayout col="0" class="cs-tile">
            <Icon name="bookmark" :size="18" class="cs-tile-glyph" />
          </GridLayout>
          <StackLayout col="1" class="cs-text">
            <Label
              :text="c.name"
              textWrap="true"
              maxLines="2"
              class="cs-name"
            />
            <Label
              :text="scoreCount(collectionPieces(c, pieces).length)"
              class="cs-meta"
            />
          </StackLayout>
          <Icon col="2" name="chevron-right" :size="16" class="cs-chevron" />
        </GridLayout>
      </template>
      <Label
        v-else
        text="Star a collection to keep it here"
        textWrap="true"
        class="cs-empty"
      />
      <GridLayout
        columns="36, *, auto, auto"
        class="cs-row cs-all"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`All collections, ${collections.length}`"
        @tap="all"
      >
        <Icon col="0" name="bookmark" :size="20" class="cs-all-glyph" />
        <Label col="1" text="All collections" class="cs-name cs-text" />
        <Label col="2" :text="String(collections.length)" class="cs-meta cs-count" />
        <Icon col="3" name="chevron-right" :size="16" class="cs-chevron" />
      </GridLayout>
      <GridLayout
        columns="36, *"
        class="cs-row"
        accessible="true"
        accessibilityRole="button"
        accessibilityLabel="New collection…"
        @tap="newCollection"
      >
        <Icon col="0" name="plus" :size="20" class="cs-new" />
        <Label col="1" text="New collection…" class="cs-text cs-new cs-new-label" />
      </GridLayout>
    </StackLayout>
  </BottomSheet>
</template>

<style>
.cs-heading {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.cs-row {
  min-height: 56;
  padding: 6 0;
}
.cs-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.cs-tile {
  width: 36;
  height: 36;
  border-radius: 8;
  background-color: var(--accent-soft);
  vertical-align: center;
}
.cs-tile-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.cs-text {
  margin-left: 12;
  vertical-align: center;
}
.cs-name {
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.cs-meta {
  font-size: 13;
  color: var(--ink-2);
}
.cs-count {
  margin-right: 12;
  vertical-align: center;
}
.cs-chevron {
  color: var(--ink-2);
  vertical-align: center;
}
.cs-empty {
  padding-bottom: 12;
  font-size: 14;
  color: var(--ink-2);
}
.cs-all {
  height: 56;
  border-top-width: 1;
  border-color: var(--hair);
}
.cs-all-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink);
}
.cs-new {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.cs-new-label {
  horizontal-align: left;
  font-family: Figtree-Medium;
  font-size: 16;
}
</style>
