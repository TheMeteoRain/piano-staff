<script setup lang="ts">
// The ways into Shared, as on the web phone: the levels, each with a line of
// music that hard, the styles, the composers with the most well-known
// scores, and the scores most people know. Then where the scores come from.
import { computed } from 'nativescript-vue'
import { Utils } from '@nativescript/core'
import {
  facetChoices,
  guestPiece,
  SHARED_SOURCES,
  type Facet,
  type SharedPiece,
} from '@piano-staff/core'
import { PieceThumbnail } from '@/entities/piece'
import { countText } from '@/shared/lib/count'

const props = defineProps<{ pieces: SharedPiece[] }>()
const emit = defineEmits<{
  narrow: [facet: Facet, value: string]
  composers: []
  see: [piece: SharedPiece]
}>()

const choices = (facet: Facet) => facetChoices(props.pieces, '', {}, facet)
const levels = computed(() =>
  choices('level').map((c) => {
    const piece = props.pieces.find((p) =>
      p.versions.some((v) => String(v.level) === c.value),
    )!
    const version = piece.versions.find((v) => String(v.level) === c.value)!
    return { ...c, piece: guestPiece({ piece, version }) }
  }),
)
const composers = computed(() => choices('composer'))
const known = computed(() => {
  const well = new Map<string, number>()
  for (const p of props.pieces.slice(0, 300))
    well.set(p.composer, (well.get(p.composer) ?? 0) + 1)
  return composers.value
    .filter((c) => c.value !== 'Traditional' && well.has(c.value))
    .sort((a, b) => well.get(b.value)! - well.get(a.value)!)
    .slice(0, 11)
})
interface Way {
  key: string
  label: string
  count?: string
  all?: boolean
  go: () => void
}
const sections = computed<{ title: string; ways: Way[] }[]>(() => [
  {
    title: 'Style',
    ways: choices('style').map((c) => ({
      key: c.value,
      label: c.label,
      count: countText(c.count),
      go: () => emit('narrow', 'style', c.value),
    })),
  },
  {
    title: 'Composer',
    ways: [
      ...known.value.map((c) => ({
        key: c.value,
        label: c.label,
        count: countText(c.count),
        go: () => emit('narrow', 'composer', c.value),
      })),
      {
        key: 'all',
        label: 'All composers',
        count: countText(composers.value.length),
        all: true,
        go: () => emit('composers'),
      },
    ],
  },
  {
    title: 'Popular',
    ways: props.pieces.slice(0, 12).map((p) => ({
      key: p.id,
      label: p.title,
      go: () => emit('see', p),
    })),
  },
])
const rowsOf = (ways: Way[]) => Array(Math.ceil(ways.length / 2)).fill('auto').join(', ')
</script>

<template>
  <StackLayout class="ways">
    <Label text="Level" class="ways-title" accessibilityRole="header" />
    <ScrollView orientation="horizontal" scrollBarIndicatorVisible="false">
      <StackLayout orientation="horizontal" class="ways-levels">
        <StackLayout
          v-for="level in levels"
          :key="level.value"
          class="ways-level"
          accessible="true"
          accessibilityRole="button"
          :accessibilityLabel="`${level.label}, ${countText(level.count)}`"
          @tap="emit('narrow', 'level', level.value)"
        >
          <PieceThumbnail :piece="level.piece" :height="60" />
          <Label :text="level.label" class="ways-level-name" />
          <Label :text="countText(level.count)" class="ways-count" />
        </StackLayout>
      </StackLayout>
    </ScrollView>
    <template v-for="section in sections" :key="section.title">
      <Label :text="section.title" class="ways-title" accessibilityRole="header" />
      <GridLayout columns="*, *" :rows="rowsOf(section.ways)" class="ways-list">
        <GridLayout
          v-for="(way, i) in section.ways"
          :key="way.key"
          :col="i % 2"
          :row="Math.floor(i / 2)"
          columns="*, auto"
          class="ways-way"
          accessible="true"
          accessibilityRole="button"
          :accessibilityLabel="[way.label, way.count].filter(Boolean).join(', ')"
          @tap="way.go"
        >
          <Label
            :text="way.label"
            textWrap="true"
            maxLines="2"
            :class="['ways-name', { all: way.all }]"
          />
          <Label v-if="way.count" col="1" :text="way.count" class="ways-count ways-count-end" />
        </GridLayout>
      </GridLayout>
    </template>
    <Label
      text="The scores come from open collections. Levels are estimated from the notes."
      textWrap="true"
      class="ways-from"
    />
    <Label
      v-for="(source, id) in SHARED_SOURCES"
      :key="id"
      :text="`${source.name} (${source.licence})`"
      textWrap="true"
      class="ways-source"
      accessibilityRole="link"
      @tap="Utils.openUrl(source.url)"
    />
  </StackLayout>
</template>

<style>
.ways {
  padding: 4 0 24 0;
}
.ways-title {
  margin: 18 16 6 16;
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
}
.ways-levels {
  padding: 0 12;
}
.ways-level {
  width: 144;
  margin: 0 4;
  padding: 8;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.ways-level-name {
  margin-top: 8;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.ways-count {
  font-size: 13;
  color: var(--ink-2);
}
.ways-count-end {
  margin-left: 8;
  vertical-align: center;
}
.ways-list {
  margin: 0 8;
}
.ways-way {
  min-height: 44;
  padding: 4 8;
}
.ways-name {
  vertical-align: center;
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink);
}
.ways-name.all {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
.ways-from {
  margin: 20 16 0 16;
  font-size: 13;
  color: var(--ink-2);
}
.ways-source {
  min-height: 44;
  padding: 8 16;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--accent);
}
</style>
