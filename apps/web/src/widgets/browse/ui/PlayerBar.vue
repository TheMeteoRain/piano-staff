<script setup lang="ts">
// The piece picked in a browsing list, along the whole bottom of the window
// (on a phone above the tab bar): its title and what is known of it
// (`which`) at the left, the piece before and after with Play between them in
// the middle, and Preview, what to do with it (`action`) and Close at the right. A line along its top edge shows how far
// the opening has played. The shell keeps the place for it (#shell-bar), so
// the side menu and the list end above it.
import { Button } from '@/shared/ui/button'
import type { Browse } from '../model/browse'
import type { BrowseItem } from '../model/item'
import ListenButton from './ListenButton.vue'

defineProps<{ browse: Browse; item: BrowseItem }>()
</script>

<template>
  <Teleport to="#shell-bar" defer>
    <section
      aria-label="Player"
      class="relative grid h-(--player-height) animate-bar-in grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)] items-center gap-3 border-t border-hair bg-card ps-4 pe-2.5 @rail/shell:gap-5 @rail/shell:px-6"
    >
      <span
        v-if="browse.listen.now.value === item.id"
        aria-hidden="true"
        class="absolute inset-x-0 -top-px h-[3px] origin-left bg-accent"
        :style="{ transform: `scaleX(${browse.listen.share.value})` }"
      />
      <div class="flex min-w-0 items-center gap-5">
        <button
          type="button"
          :aria-label="`Preview ${item.title}`"
          class="group min-w-0 flex-1 text-left"
          @click="browse.showPage(true)"
        >
          <span
            class="block truncate text-title text-ink underline-offset-3 pointer-fine:group-hover:underline"
            >{{ item.title }}</span
          >
          <span
            class="block truncate text-meta"
            :class="browse.listen.failed.value === item.id ? 'font-semibold text-warn' : 'text-ink-2'"
            >{{
              browse.listen.failed.value === item.id ? 'This piece couldn’t be played' : item.composer
            }}</span
          >
        </button>
        <div class="hidden min-w-0 flex-1 @[960px]/shell:block"><slot name="which" /></div>
      </div>
      <div class="flex shrink-0 items-center gap-2.5">
        <span class="hidden @rail/shell:inline-flex">
          <Button
            kind="icon-plain"
            size="touch"
            icon="chevron-left"
            label="Previous piece"
            :disabled="!browse.neighbour(-1)"
            @press="browse.step(-1)"
          />
        </span>
        <ListenButton :item="item" :browse="browse" large />
        <span class="hidden @rail/shell:inline-flex">
          <Button
            kind="icon-plain"
            size="touch"
            icon="chevron-right"
            label="Next piece"
            :disabled="!browse.neighbour(1)"
            @press="browse.step(1)"
          />
        </span>
      </div>
      <div class="flex items-center justify-end gap-2 @rail/shell:gap-3 @[1080px]/shell:gap-5">
        <span class="hidden @rail/shell:inline-flex">
          <Button
            kind="ghost"
            size="touch"
            :label="browse.pageOpen.value ? 'Hide preview' : 'Preview'"
            class="@sidebar/shell:h-10"
            @press="browse.showPage(!browse.pageOpen.value)"
          />
        </span>
        <slot name="action" />
        <Button
          kind="icon-plain"
          size="touch"
          icon="x"
          label="Close player"
          class="-ms-2"
          @press="browse.close()"
        />
      </div>
    </section>
  </Teleport>
</template>
