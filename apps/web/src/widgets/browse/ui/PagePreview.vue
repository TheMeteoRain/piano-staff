<script setup lang="ts">
// The piece in the player bar, beside the list: all that is known of it, then
// its first page, with the others to turn to. Where the
// two don't fit side by side it takes the list's place, and closing it brings
// the list back. Its head says which piece of the list it is, and in a
// narrow window holds what the bar has no room for (`which`). A `notice`
// about the piece comes first.
import { useReadScore, WholeScore } from '@/entities/music'
import { FactList } from '@/entities/piece'
import { Button } from '@/shared/ui/button'
import type { Browse } from '../model/browse'
import type { BrowseItem } from '../model/item'

const props = defineProps<{ browse: Browse; item: BrowseItem }>()
const { read, time } = useReadScore(() => props.item.music)
</script>

<template>
  <section
    :aria-label="`Page of ${item.title}`"
    class="absolute inset-0 z-[3] flex animate-page-in flex-col overflow-hidden rounded-card border border-hair bg-card shadow-rest @min-[620px]/area:static @min-[620px]/area:max-w-[560px] @min-[620px]/area:flex-[0_0_46%]"
  >
    <header class="flex min-h-[52px] shrink-0 items-center gap-2 border-b border-hair py-1 ps-4 pe-2">
      <div class="min-w-0 @[960px]/shell:hidden"><slot name="which" /></div>
      <p class="me-auto shrink-0 text-meta whitespace-nowrap text-ink-2 @max-[960px]/shell:ms-auto @max-[960px]/shell:me-1">
        <template v-if="browse.at.value >= 0"
          >{{ (browse.at.value + 1).toLocaleString('en') }} of
          {{ browse.count.value.toLocaleString('en') }}</template
        >
      </p>
      <slot name="actions" />
      <Button
        kind="icon-plain"
        size="touch"
        icon="x"
        label="Close preview"
        class="@sidebar/shell:size-9"
        @press="browse.showPage(false)"
      />
    </header>
    <div
      :key="item.id"
      class="min-h-0 flex-1 overflow-y-auto bg-thumb p-4 [scrollbar-width:thin]"
    >
      <slot name="notice" />
      <FactList :title="item.title" :facts="item.facts(read)" class="mb-5" />
      <WholeScore
        :music="item.music"
        :title="item.title"
        :composer="item.composer"
        @drawn="time"
      />
    </div>
  </section>
</template>
