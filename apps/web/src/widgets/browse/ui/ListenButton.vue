<script setup lang="ts">
// Plays the start of a piece, or stops it. While it loads the button turns.
import { Icon } from '@/shared/ui/icon'
import type { Browse } from '../model/browse'
import type { BrowseItem } from '../model/item'

defineProps<{ item: BrowseItem; browse: Browse; large?: boolean }>()
</script>

<template>
  <button
    type="button"
    :aria-label="`${browse.listen.now.value === item.id ? 'Stop' : 'Play'} ${item.title}`"
    :class="[
      large ? 'size-11' : 'size-9 pointer-coarse:size-11',
      browse.listen.now.value === item.id
        ? 'bg-accent text-on-accent'
        : 'bg-accent-soft-solid text-accent group-data-current:bg-card pointer-fine:hover:bg-accent pointer-fine:hover:text-on-accent',
    ]"
    class="relative z-[2] grid shrink-0 place-items-center rounded-control transition-colors duration-150"
    @click.stop="browse.toggle(item)"
    @dblclick.stop
  >
    <Icon
      v-if="browse.listen.now.value === item.id && browse.listen.loading.value"
      name="loader-circle"
      :size="16"
      class="animate-spin"
    />
    <Icon
      v-else
      :name="browse.listen.now.value === item.id ? 'square' : 'play'"
      :size="browse.listen.now.value === item.id ? 13 : 15"
      fill="currentColor"
    />
  </button>
</template>
