<script setup lang="ts">
// A settings section: its heading (18px section title from the rail width,
// a 13px group header on phone), a panel of rows with inset dividers, and
// an optional note under it (on phone it carries the rows' descriptions).
// It shows while its category is picked (or All) and, during a search,
// while it has a match; the notes give way to the results. A category can
// hold more than one group: the others name their own `anchor`, and each
// names its `rows` so a search shows only the groups with a match.
import { inject } from 'vue'
import { Panel } from '@/shared/ui/panel'
import { settingsView } from '@/shared/ui/settings-row'
import type { CategoryId } from '../model/settings'

defineProps<{
  id: CategoryId
  /** the section's element id when it isn't the category's first group */
  anchor?: string
  /** its rows' ids, when its category has other groups */
  rows?: readonly string[]
  title: string
  /** one line under the heading */
  line?: string
  note?: string
  phoneNote?: string
}>()
const view = inject(settingsView)!
</script>

<template>
  <section
    v-if="
      view.shows(id) &&
      (!rows || !view.searching() || rows.some((r) => view.row(r)))
    "
    :id="anchor ?? id"
    :aria-labelledby="`${anchor ?? id}-title`"
  >
    <h2
      :id="`${anchor ?? id}-title`"
      :class="[
        'ml-4 text-meta font-semibold text-ink-2 @rail/shell:ml-0.5',
        // a category's further group is a sub-heading under the category's title
        !anchor && '@rail/shell:ml-0 @rail/shell:text-section @rail/shell:text-ink',
      ]"
    >
      {{ title }}
    </h2>
    <p v-if="line" class="mx-4 mt-1 text-meta text-ink-2 @rail/shell:mx-0.5">
      {{ line }}
    </p>
    <Panel
      class="mt-2.5 divide-y divide-hair px-4 py-0 @rail/shell:mt-3 @rail/shell:px-[18px]"
    >
      <slot />
    </Panel>
    <template v-if="!view.searching()">
      <p
        v-if="phoneNote"
        class="mx-4 mt-1.5 text-meta text-ink-2 @rail/shell:hidden"
      >
        {{ phoneNote }}
      </p>
      <p
        v-if="note"
        class="mx-4 mt-1.5 hidden text-meta text-ink-2 @rail/shell:mt-3 @rail/shell:block"
      >
        {{ note }}
      </p>
    </template>
  </section>
</template>
