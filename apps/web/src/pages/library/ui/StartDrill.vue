<script setup lang="ts">
// Under the empty library: the drills, which work without any import.
// Phone: rows in one panel; rail: stacked full-width rows, like the import
// rows above; sidebar shells: three cards in a row. Note
// reading opens Exercises (the learner picks a clef there); the others
// start their drill.
import { RouterLink } from 'vue-router'
import { Icon } from '@/shared/ui/icon'

const DRILLS = [
  {
    name: 'Note reading',
    about: 'Treble, bass or both staves',
    to: '/exercises',
    glyph: 'note',
  },
  {
    name: 'Key signatures',
    about: 'Name keys from sharps and flats',
    to: '/exercises/keys-mixed',
    glyph: 'keys',
  },
  {
    name: 'Chords',
    about: 'Name and play triads',
    to: '/exercises/chords-triads',
    glyph: 'chord',
  },
] as const
</script>

<template>
  <section aria-labelledby="start-drill">
    <h2
      id="start-drill"
      class="flex flex-wrap items-baseline gap-x-2.5 text-section"
    >
      <span class="@rail/shell:hidden">Or start a drill</span>
      <span class="hidden @rail/shell:inline">No score yet? Start a drill</span>
      <span class="hidden text-meta font-medium text-ink-2 @rail/shell:inline"
        >works without any import</span
      >
    </h2>

    <ul
      class="mt-2.5 divide-y divide-hair rounded-card border border-hair bg-card shadow-rest @rail/shell:mt-3.5 @rail/shell:grid @rail/shell:gap-4 @sidebar/shell:grid-cols-3 @rail/shell:divide-y-0 @rail/shell:border-0 @rail/shell:bg-transparent @rail/shell:shadow-none"
      aria-label="Drills"
    >
      <li v-for="d in DRILLS" :key="d.name" class="grid">
        <RouterLink
          :to="d.to"
          class="flex h-[60px] items-center gap-3 px-3.5 transition-[background-color,border-color,box-shadow] duration-150 @rail/shell:h-auto @rail/shell:min-h-[74px] @rail/shell:gap-3.5 @rail/shell:rounded-card @rail/shell:border @rail/shell:border-hair @rail/shell:bg-card @rail/shell:px-[18px] @rail/shell:py-3.5 @rail/shell:shadow-rest @sidebar/shell:min-h-24 @sidebar/shell:px-4 @sidebar/shell:py-0 pointer-fine:hover:bg-card-hover @rail/shell:pointer-fine:hover:border-hair-strong @rail/shell:pointer-fine:hover:shadow-raised"
        >
          <span
            class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent @rail/shell:size-10 @sidebar/shell:size-11"
          >
            <svg
              viewBox="0 0 18 18"
              class="size-[18px]"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <template v-if="d.glyph === 'note'">
                <ellipse
                  cx="6.5"
                  cy="13"
                  rx="2.6"
                  ry="2"
                  fill="currentColor"
                  stroke="none"
                />
                <path d="M9 13V3.5c1.5 1.4 3.6 2.1 4 4.5" />
              </template>
              <template v-else-if="d.glyph === 'keys'">
                <path d="M3 6h12M3 9h12M3 12h12" stroke-width="1.2" />
                <path d="M7.5 4v10M10.5 4v10" />
              </template>
              <template v-else>
                <ellipse
                  v-for="y in [4.5, 9, 13.5]"
                  :key="y"
                  cx="9"
                  :cy="y"
                  rx="2.4"
                  ry="1.9"
                  fill="currentColor"
                  stroke="none"
                />
              </template>
            </svg>
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-title text-ink">{{ d.name }}</span>
            <span class="mt-0.5 block text-meta text-ink-2">{{ d.about }}</span>
          </span>
          <Icon name="chevron-right" :size="18" class="text-ink-2" />
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
