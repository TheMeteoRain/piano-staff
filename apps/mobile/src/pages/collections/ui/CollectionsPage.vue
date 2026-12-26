<script setup lang="ts">
// The Collections screen on the phone (FEATURES.md › Organising the Library
// › The Collections screen), as on the web phone: the title with a 44pt +
// (New collection), how many collections there are, and each collection as a
// small fan of its first pages over its name and how many scores it holds,
// oldest first, two beside each other. The fan and the name open it. A 44pt
// star sits beside the name (starred ones list in the Collections tab's
// sheet). With no collections a card says what they are for.
import { computed, ref, watch } from 'nativescript-vue'
import {
  collectionPieces,
  collectionsSummary,
  scoreCount,
  type Collection,
  type Piece,
} from '@piano-staff/core'
import { Screen } from '@nativescript/core'
import { FirstPage } from '@/entities/piece'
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
// two beside each other, at least
const ROOM = Screen.mainScreen.widthDIPs - 32
const ACROSS = Math.max(2, Math.floor(ROOM / 220))
const rows = computed(() =>
  Array.from({ length: Math.ceil(collections.value.length / ACROSS) }, (_, i) =>
    collections.value.slice(i * ACROSS, (i + 1) * ACROSS),
  ),
)
// how each page of a fan lies: shifted and turned
const FANS = [
  [[0, 0]],
  [
    [-16, -4],
    [16, 4],
  ],
  [
    [-30, -7],
    [30, 7],
    [0, 0],
  ],
] as const
/** The first three pieces; the first lies on top, so it is drawn last. */
function fan(c: Collection) {
  const [top, ...under] = collectionPieces(c, pieces.value).slice(0, 3)
  if (!top) return []
  return [...under, top].map((piece, i, all) => {
    const [x, turn] = FANS[all.length - 1]![i]!
    return { piece, x, turn }
  })
}
const summary = computed(() => collectionsSummary(collections.value.length))
</script>

<template>
  <Page actionBarHidden="true" androidOverflowEdge="bottom" @navigatedTo="readPieces">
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
              v-for="row in rows"
              :key="row[0]!.id"
              :columns="Array(ACROSS).fill('*').join(', ')"
              class="collections-row"
            >
              <GridLayout
                v-for="(c, n) in row"
                :key="c.id"
                :col="n"
                rows="184, auto"
              >
                <GridLayout
                  rowSpan="2"
                  rows="184, auto"
                  accessible="true"
                  accessibilityRole="button"
                  :accessibilityLabel="`${c.name}, ${scoreCount(count(c))}`"
                  @tap="openCollection(c.id)"
                >
                  <GridLayout v-if="fan(c).length === 0" class="collections-tile">
                    <Icon name="bookmark" :size="22" class="collections-none" />
                  </GridLayout>
                  <FirstPage
                    v-for="{ piece, x, turn } in fan(c)"
                    :key="piece.id"
                    :piece="piece"
                    :width="112"
                    :height="150"
                    :translateX="x"
                    :rotate="turn"
                    class="collections-page"
                  />
                  <StackLayout row="1" class="collections-text">
                    <Label :text="c.name" textWrap="true" class="collections-name" />
                    <Label :text="scoreCount(count(c))" class="collections-meta" />
                  </StackLayout>
                </GridLayout>
                <GridLayout
                  row="1"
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
  margin: 8 16 0 16;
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
  margin-top: 16;
}
.collections-row {
  margin-bottom: 24;
}
.collections-tile {
  width: 112;
  height: 150;
  border-radius: 4;
  border-width: 1.5;
  border-color: var(--hair-strong);
}
.collections-none {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink-2);
}
.collections-page {
  horizontal-align: center;
  vertical-align: center;
}
.collections-text {
  min-height: 44;
  margin: 4 40 0 40;
}
.collections-name {
  font-family: Figtree-SemiBold;
  font-size: 16;
  letter-spacing: -0.01;
  text-align: center;
  color: var(--ink);
}
.collections-meta {
  text-align: center;
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
.collections-star {
  width: 44;
  height: 44;
  border-radius: 8;
  horizontal-align: right;
  vertical-align: top;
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
</style>
