<script setup lang="ts">
// A piece in a list, as on the web phone: its first line of music, its first
// page or its name (`look`). The whole tile picks it; the play button and the
// `menu` slot sit beside it. While pieces are chosen (`selected` set) the
// tile is a checkbox, shown in the play button's place; a `held` one (already
// in the collection pieces are being added to) can't be changed. `current` is
// the piece in the player bar.
import { computed } from 'nativescript-vue'
import {
  collectionMark,
  pieceTags,
  type BrowseLook,
  type Piece,
} from '@piano-staff/core'
import { Checkbox } from '@/shared/ui/checkbox'
import { Icon } from '@/shared/ui/icon'
import FirstPage from './FirstPage.vue'
import MarkedLabel from './MarkedLabel.vue'
import PieceThumbnail from './PieceThumbnail.vue'

const props = withDefaults(
  defineProps<{
    piece: Piece
    look: BrowseLook
    /** its stage, or when it was last practised or added */
    status: string
    /** the width of a page tile */
    width: number
    /** its opening is playing, or about to */
    playing?: boolean
    loading?: boolean
    current?: boolean
    selected?: boolean
    held?: boolean
    /** in Shared's list: whether it is in the Library already */
    owned?: boolean
    /** the names of the collections the piece is in, for its mark */
    collections?: string[]
    /** what a search found it by, when its title and composer don't say */
    found?: string
    /** the words of the search, marked in its title and composer */
    words?: string[]
    /** in Shared's list: how hard its scores are */
    level?: string
    /** in Shared's list: how many scores of it there are */
    versions?: number
  }>(),
  { selected: undefined, owned: undefined, collections: () => [], found: undefined, words: () => [], level: undefined, versions: undefined },
)
const emit = defineEmits<{ press: []; listen: [] }>()

// how hard it is, then in the Library who can see it: Public (taken from
// Shared) or Private (the learner's own)
const tags = computed(() =>
  props.level === undefined ? pieceTags(props.piece) : [props.level].filter(Boolean),
)
const choosing = computed(() => props.selected !== undefined)
const washed = computed(
  () => (props.current && !choosing.value) || (props.selected && !props.held),
)
const versionsLine = computed(() =>
  props.versions && props.versions > 1 ? `${props.versions} versions` : '',
)
const line = computed(() =>
  [
    props.piece.composer,
    props.look === 'lines' && versionsLine.value,
    props.found,
  ]
    .filter(Boolean)
    .join(' · '),
)
const label = computed(() =>
  [
    props.piece.title,
    props.piece.composer,
    versionsLine.value,
    props.status,
    ...tags.value,
    props.found,
    props.collections.length && collectionMark(props.collections).label,
    props.held && 'already in the collection',
  ]
    .filter(Boolean)
    .join(', '),
)
const listenGlyph = computed(() =>
  props.loading ? 'loader-circle' : props.playing ? 'square' : 'play',
)
</script>

<template>
  <GridLayout
    :class="['piece-tile', `piece-tile-${look}`, { 'piece-tile-on': washed, 'piece-tile-held': held }]"
  >
    <!-- under the tile's parts, so a press between them picks the piece -->
    <StackLayout
      accessible="true"
      :accessibilityRole="choosing ? 'checkbox' : 'button'"
      :accessibilityState="choosing ? (selected ? 'checked' : 'unchecked') : undefined"
      :accessibilityLabel="label"
      @tap="!held && emit('press')"
    />
    <template v-if="look === 'pages'">
      <StackLayout isPassThroughParentEnabled="true">
        <GridLayout isUserInteractionEnabled="false">
          <FirstPage :piece="piece" :width="width - 16" :height="216" :words="words" />
          <StackLayout class="piece-tile-page-tags">
            <Label
              v-for="tag in tags"
              :key="tag"
              :text="tag"
              :class="['piece-tile-tag', { public: tag === 'Public', private: tag === 'Private' }]"
            />
          </StackLayout>
          <Checkbox v-if="choosing" :checked="!!selected" class="piece-tile-page-box" />
        </GridLayout>
        <GridLayout columns="*, auto, auto, auto" isPassThroughParentEnabled="true">
          <Label
            :text="found || status"
            maxLines="1"
            :class="['piece-tile-meta piece-tile-middle', { found }]"
            isUserInteractionEnabled="false"
          />
          <StackLayout
            v-if="collections.length"
            col="1"
            orientation="horizontal"
            class="piece-tile-mark"
            testID="collection-mark"
            isUserInteractionEnabled="false"
          >
            <Icon name="bookmark" :size="14" class="piece-tile-mark-text" />
            <Label :text="String(collections.length)" class="piece-tile-mark-text piece-tile-mark-count" />
          </StackLayout>
          <Label
            v-if="versionsLine"
            col="2"
            :text="versionsLine"
            class="piece-tile-meta piece-tile-versions"
            isUserInteractionEnabled="false"
          />
          <GridLayout col="3" :visibility="choosing ? 'hidden' : 'visible'">
            <slot name="menu" />
          </GridLayout>
        </GridLayout>
      </StackLayout>
      <GridLayout
        v-if="!choosing"
        :class="['piece-tile-listen piece-tile-page-listen', { on: playing }]"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`${playing ? 'Stop' : 'Play'} ${piece.title}`"
        @tap="emit('listen')"
      >
        <Icon :name="listenGlyph" :size="16" class="piece-tile-listen-glyph" />
      </GridLayout>
    </template>

    <GridLayout
      v-else
      columns="44, *, auto"
      rows="auto, auto"
      class="piece-tile-body"
      isPassThroughParentEnabled="true"
    >
      <Checkbox v-if="choosing" :checked="!!selected" class="piece-tile-box" />
      <GridLayout
        v-else
        :class="['piece-tile-listen', { on: playing }]"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`${playing ? 'Stop' : 'Play'} ${piece.title}`"
        @tap="emit('listen')"
      >
        <Icon :name="listenGlyph" :size="16" class="piece-tile-listen-glyph" />
      </GridLayout>
      <StackLayout col="1" class="piece-tile-text" isUserInteractionEnabled="false">
        <GridLayout columns="*, auto, auto">
          <MarkedLabel :text="piece.title" :words="words" maxLines="1" class="piece-tile-title" />
          <Icon v-if="owned" col="1" name="check" :size="14" class="piece-tile-owned" />
          <Label col="2" :text="status" :class="['piece-tile-meta piece-tile-status', { last: owned !== undefined }]" />
        </GridLayout>
        <GridLayout columns="*, auto, auto">
          <MarkedLabel :text="line" :words="found ? [] : words" maxLines="1" :class="['piece-tile-meta piece-tile-middle', { found }]" />
          <StackLayout col="1" orientation="horizontal">
            <Label
              v-for="tag in tags"
              :key="tag"
              :text="tag"
              :class="['piece-tile-tag', { public: tag === 'Public', private: tag === 'Private' }]"
            />
          </StackLayout>
          <StackLayout
            v-if="collections.length"
            col="2"
            orientation="horizontal"
            class="piece-tile-mark"
            testID="collection-mark"
          >
            <Icon name="bookmark" :size="14" class="piece-tile-mark-text" />
            <Label :text="String(collections.length)" class="piece-tile-mark-text piece-tile-mark-count" />
          </StackLayout>
        </GridLayout>
      </StackLayout>
      <GridLayout col="2" :visibility="choosing ? 'hidden' : 'visible'">
        <slot name="menu" />
      </GridLayout>
      <PieceThumbnail
        v-if="look === 'lines'"
        row="1"
        colSpan="3"
        :piece="piece"
        :height="68"
        class="piece-tile-line"
        isUserInteractionEnabled="false"
      />
    </GridLayout>
  </GridLayout>
</template>

<style>
.piece-tile-on {
  background-color: var(--accent-soft);
}
.piece-tile-held {
  opacity: 0.5;
}
.piece-tile-pages {
  border-radius: 8;
}
.piece-tile-pages > StackLayout {
  padding: 8 8 0 8;
}
.piece-tile-body {
  padding: 10 4 10 14;
}
.piece-tile-names .piece-tile-body {
  padding: 8 4 8 14;
}
.piece-tile-text {
  margin-left: 12;
  vertical-align: center;
}
.piece-tile-title {
  font-family: Figtree-SemiBold;
  font-size: 16;
  letter-spacing: -0.01;
  color: var(--ink);
}
.piece-tile-meta {
  font-size: 13;
  color: var(--ink-2);
}
.piece-tile-meta.found {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
.piece-tile-middle {
  vertical-align: center;
}
.piece-tile-versions {
  margin: 0 2 0 8;
  vertical-align: center;
}
.piece-tile-status {
  margin-left: 10;
  vertical-align: center;
}
/* no ⋯ after it */
.piece-tile-status.last {
  margin-right: 10;
}
.piece-tile-owned {
  margin: 0 -6 0 10;
  vertical-align: center;
  color: var(--accent);
}
.piece-tile-tag {
  margin-left: 8;
  padding: 2 6;
  border-radius: 4;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 12;
  color: var(--on-tag-level);
  background-color: var(--tag-level);
}
.piece-tile-tag.private {
  color: var(--on-tag-private);
  background-color: var(--tag-private);
}
.piece-tile-tag.public {
  color: var(--on-accent);
  background-color: var(--accent);
}
.piece-tile-mark {
  margin-left: 8;
}
.piece-tile-mark-text {
  vertical-align: center;
  color: var(--ink-2);
}
.piece-tile-mark-count {
  margin-left: 3;
  font-family: Figtree-SemiBold;
  font-size: 13;
}
.piece-tile-line {
  margin: 8 10 0 0;
}
.piece-tile-box {
  horizontal-align: center;
  vertical-align: center;
}
.piece-tile-listen {
  width: 44;
  height: 44;
  border-radius: 8;
  background-color: var(--accent-soft-solid);
}
.piece-tile-listen.on {
  background-color: var(--accent);
}
.piece-tile-listen-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.piece-tile-listen.on .piece-tile-listen-glyph {
  color: var(--on-accent);
}
.piece-tile-page-tags {
  horizontal-align: left;
  vertical-align: bottom;
  margin-bottom: 6;
}
.piece-tile-page-tags .piece-tile-tag {
  margin-top: 8;
  horizontal-align: left;
}
.piece-tile-page-box {
  margin: 0 10 10 0;
  horizontal-align: right;
  vertical-align: bottom;
}
.piece-tile-page-listen {
  margin: 0 16 60 0;
  horizontal-align: right;
  vertical-align: bottom;
}
</style>
