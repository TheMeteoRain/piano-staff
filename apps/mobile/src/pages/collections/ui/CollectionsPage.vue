<script setup lang="ts">
// The Collections screen on the phone (FEATURES.md › Organising the Library
// › The Collections screen), as on the web phone: the title with a 44pt +
// (New collection), how many collections there are, and one card listing
// them, oldest first. A 68pt row shows the collection's tile, name and how
// many scores it holds; only that part opens it, so a tap that misses it
// never does. A 44pt star follows after a gap (starred ones list in the
// Collections tab's sheet). The list ends with a New collection… row. With
// no collections a card says what they are for.
import { computed, ref, watch } from 'nativescript-vue'
import {
  collectionPieces,
  collectionsSummary,
  scoreCount,
  type Collection,
  type Piece,
} from '@piano-staff/core'
import {
  openCollection,
  openNewCollection,
  useCollections,
} from '@/features/collections'
import { StageToast } from '@/features/move-stage'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { activeTab } from '@/shared/lib/navigation'
import { usePressed } from '@/shared/lib/pressed'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { ScreenTitle } from '@/shared/ui/screen-title'

const { scores } = useAdapters()
const { list: collections, loaded, star } = useCollections()
const { pressed: newPressed, onTouch: onNewTouch } = usePressed()

// the pieces in the library, so a row counts only the scores still there
const pieces = ref<Piece[]>([])
const readPieces = async () => (pieces.value = await scores.list())
watch(libraryChanges, readPieces, { immediate: true })
watch(activeTab, (tab) => tab === 'collections' && void readPieces())
const count = (c: Collection) => collectionPieces(c, pieces.value).length
const summary = computed(() => collectionsSummary(collections.value.length))
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="readPieces">
    <GridLayout>
      <ScrollView>
        <StackLayout class="collections">
          <GridLayout columns="*, auto" rows="auto">
            <ScreenTitle text="Collections" col="0" verticalAlignment="center" />
            <GridLayout
              v-if="collections.length > 0"
              col="1"
              :class="['collections-new', { pressed: newPressed }]"
              accessible="true"
              accessibilityRole="button"
              accessibilityLabel="New collection"
              @tap="openNewCollection()"
              @touch="onNewTouch"
            >
              <Icon name="plus" :size="22" class="collections-new-glyph" />
            </GridLayout>
          </GridLayout>
          <Label v-if="loaded" :text="summary" class="collections-summary" />

          <StackLayout
            v-if="loaded && collections.length === 0"
            class="collections-empty"
          >
            <GridLayout class="collections-empty-tile">
              <Icon name="bookmark" :size="22" class="collections-accent" />
            </GridLayout>
            <Label text="No collections yet" class="collections-empty-title" />
            <Label
              text="Keep scores together, like a recital programme or everything for an exam. A score can be in several collections."
              textWrap="true"
              class="collections-empty-body"
            />
            <Button
              icon="plus"
              label="New collection"
              class="collections-empty-action"
              @press="openNewCollection()"
            />
          </StackLayout>

          <StackLayout
            v-else-if="loaded"
            class="collections-list"
            accessibilityLabel="Collections"
          >
            <GridLayout
              v-for="(c, i) in collections"
              :key="c.id"
              columns="*, 44"
              :class="['collections-row', { 'collections-divider': i > 0 }]"
            >
              <!-- only the tile and the name open it; the star keeps a gap -->
              <GridLayout
                col="0"
                columns="44, *"
                class="collections-open"
                accessible="true"
                accessibilityRole="button"
                :accessibilityLabel="`${c.name}, ${scoreCount(count(c))}`"
                @tap="openCollection(c.id)"
              >
                <GridLayout col="0" class="collections-tile">
                  <Icon name="bookmark" :size="20" class="collections-accent" />
                </GridLayout>
                <StackLayout col="1" class="collections-text">
                  <Label :text="c.name" textWrap="true" class="collections-name" />
                  <Label :text="scoreCount(count(c))" class="collections-meta" />
                </StackLayout>
              </GridLayout>
              <GridLayout
                col="1"
                class="collections-star"
                accessible="true"
                accessibilityRole="button"
                :accessibilityLabel="`Star ${c.name}`"
                :accessibilityState="c.starredAt ? 'checked' : 'unchecked'"
                @tap="star(c, !c.starredAt)"
              >
                <Image
                  v-if="c.starredAt"
                  src="~/images/star-filled.png"
                  class="collections-star-filled"
                />
                <Icon v-else name="star" :size="20" class="collections-star-off" />
              </GridLayout>
            </GridLayout>
            <GridLayout
              columns="44, *"
              class="collections-add collections-divider"
              accessible="true"
              accessibilityRole="button"
              accessibilityLabel="New collection…"
              @tap="openNewCollection()"
            >
              <Icon col="0" name="plus" :size="20" class="collections-add-glyph" />
              <Label col="1" text="New collection…" class="collections-add-label" />
            </GridLayout>
          </StackLayout>
        </StackLayout>
      </ScrollView>
      <!-- a collection deleted on its page, which has gone back here -->
      <StageToast class="collections-toast" />
    </GridLayout>
  </Page>
</template>

<style>
.collections {
  padding: 16 16 24 16;
}
.collections-toast {
  margin: 0 16 12 16;
}
.collections-new {
  width: 44;
  height: 44;
  margin-left: 12;
  border-radius: 8;
  background-color: var(--accent);
  vertical-align: center;
}
.collections-new.pressed {
  background-color: var(--accent-pressed);
}
.collections-new-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--on-accent);
}
.collections-summary {
  margin-top: 8;
  font-size: 15;
  color: var(--ink-2);
}
.collections-accent {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.collections-empty {
  margin-top: 24;
  padding: 48 24;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.collections-empty-tile {
  width: 48;
  height: 48;
  border-radius: 12;
  background-color: var(--accent-soft);
  horizontal-align: center;
}
.collections-empty-title {
  margin-top: 16;
  text-align: center;
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
}
.collections-empty-body {
  margin-top: 8;
  text-align: center;
  font-size: 14;
  color: var(--ink-2);
}
.collections-empty-action {
  margin-top: 20;
  horizontal-align: center;
}
.collections-list {
  margin-top: 24;
  padding: 0 14;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.collections-row {
  min-height: 68;
}
.collections-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.collections-open {
  margin-right: 8;
  padding: 10 0;
}
.collections-tile {
  width: 44;
  height: 44;
  border-radius: 8;
  background-color: var(--accent-soft);
  vertical-align: center;
}
.collections-text {
  margin-left: 12;
  vertical-align: center;
}
.collections-name {
  font-family: Figtree-SemiBold;
  font-size: 16;
  letter-spacing: -0.01;
  color: var(--ink);
}
.collections-meta {
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
.collections-star {
  width: 44;
  height: 44;
  border-radius: 8;
  vertical-align: center;
}
.collections-star-off {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink-2);
}
.collections-star-filled {
  width: 20;
  height: 20;
  horizontal-align: center;
  vertical-align: center;
  tint-color: var(--accent);
}
.collections-add {
  height: 60;
}
.collections-add-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.collections-add-label {
  margin-left: 12;
  vertical-align: center;
  font-family: Figtree-Medium;
  font-size: 16;
  color: var(--accent);
}
</style>
