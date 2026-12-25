<script setup lang="ts">
// The ways into Shared: the levels, each with a line of music that hard, the
// styles, the composers with the most well-known pieces, and the pieces most
// people know. Each says how many pieces it holds. Then where the scores
// come from.
import { computed } from 'vue'
import {
  facetChoices,
  SHARED_SOURCES,
  surname,
  type Facet,
  type SharedPiece,
} from '@piano-staff/core'
import { FirstLine, sharedMusic } from '@/entities/music'
import { useAdapters } from '@/shared/adapters'

const props = defineProps<{ pieces: SharedPiece[] }>()
const emit = defineEmits<{
  narrow: [facet: Facet, value: string]
  composers: []
  see: [piece: SharedPiece]
}>()
const { shared } = useAdapters()

const choices = (facet: Facet) => facetChoices(props.pieces, '', {}, facet)
const levels = computed(() =>
  choices('level').map((c) => ({
    ...c,
    music: sharedMusic(
      props.pieces
        .flatMap((p) => p.versions)
        .find((v) => String(v.level) === c.value)!,
      { shared },
    ),
  })),
)
const styles = computed(() => choices('style'))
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
const LINK =
  'flex w-full items-center justify-between gap-3 rounded-sm px-2 py-[7px] text-left text-control font-medium @rail/shell:text-body text-ink transition-colors duration-150 pointer-fine:hover:bg-accent-soft pointer-coarse:min-h-11'
const LINKS = 'grid grid-cols-2 gap-x-1.5 @rail/shell:gap-x-4 @sidebar/shell:grid-cols-3'
const SECTION =
  'grid gap-x-5 gap-y-2 border-t border-hair px-3 py-4 first:border-t-0 @rail/shell:grid-cols-[130px_minmax(0,1fr)] @rail/shell:px-5'
</script>

<template>
  <div class="mt-4 rounded-card border border-hair bg-card text-body shadow-rest">
    <section :class="SECTION" aria-labelledby="by-level">
      <h2 id="by-level" class="px-2 text-section @rail/shell:px-0">Level</h2>
      <ul
        class="-mx-3 grid grid-cols-[repeat(5,128px)] gap-2 overflow-x-auto px-3 [scrollbar-width:none] @rail/shell:mx-0 @rail/shell:grid-cols-5 @rail/shell:px-0"
      >
        <li v-for="level in levels" :key="level.value" class="min-w-0">
          <button
            type="button"
            class="w-full rounded-control p-2 text-left transition-colors duration-150 pointer-fine:hover:bg-accent-soft"
            @click="emit('narrow', 'level', level.value)"
          >
            <FirstLine :music="level.music" class="mb-1.5 h-14 [--staff-space:3.6px]" />
            <span class="block text-title text-ink">{{ level.label }}</span>
            <span class="block text-meta text-ink-2">{{ level.count.toLocaleString('en') }}</span>
          </button>
        </li>
      </ul>
    </section>
    <section :class="SECTION" aria-labelledby="by-style">
      <h2 id="by-style" class="px-2 text-section @rail/shell:px-0">Style</h2>
      <ul :class="LINKS">
        <li v-for="c in styles" :key="c.value" class="min-w-0">
          <button type="button" :class="LINK" @click="emit('narrow', 'style', c.value)">
            <span class="truncate">{{ c.label }}</span>
            <span class="text-meta text-ink-2">{{ c.count.toLocaleString('en') }}</span>
          </button>
        </li>
      </ul>
    </section>
    <section :class="SECTION" aria-labelledby="by-composer">
      <h2 id="by-composer" class="px-2 text-section @rail/shell:px-0">Composer</h2>
      <ul :class="LINKS">
        <li v-for="c in known" :key="c.value" class="min-w-0">
          <button type="button" :class="LINK" @click="emit('narrow', 'composer', c.value)">
            <span class="truncate">{{ c.label }}</span>
            <span class="text-meta text-ink-2">{{ c.count.toLocaleString('en') }}</span>
          </button>
        </li>
        <li class="min-w-0">
          <button type="button" :class="[LINK, 'font-semibold text-accent!']" @click="emit('composers')">
            All composers
            <span class="text-meta text-ink-2">{{ composers.length }}</span>
          </button>
        </li>
      </ul>
    </section>
    <section :class="SECTION" aria-labelledby="popular">
      <h2 id="popular" class="px-2 text-section @rail/shell:px-0">Popular</h2>
      <ul :class="LINKS">
        <li v-for="p in pieces.slice(0, 12)" :key="p.id" class="min-w-0">
          <button type="button" :class="LINK" @click="emit('see', p)">
            <span class="line-clamp-2 @rail/shell:line-clamp-1">{{ p.title }}</span>
            <span class="hidden shrink-0 @rail/shell:block text-meta text-ink-2">{{ surname(p.composer) }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
  <p class="mt-4 max-w-[75ch] text-meta text-pretty text-ink-2">
    The scores come from
    <template v-for="(source, id, i) in SHARED_SOURCES" :key="id"
      ><template v-if="i"> and </template
      ><a
        :href="source.url"
        target="_blank"
        rel="noreferrer"
        class="font-semibold text-accent underline-offset-3 pointer-fine:hover:underline"
        >{{ source.name }}</a
      >
      ({{ source.licence }})</template
    >. Levels are estimated from the notes.
  </p>
</template>
