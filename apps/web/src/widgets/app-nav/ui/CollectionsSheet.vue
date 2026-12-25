<script setup lang="ts">
// The phone Collections tab's sheet: the starred collections, in the order
// they were starred, each with how many scores it holds; then All
// collections (the Collections screen) and New collection…. With none
// starred, a line says how to keep one here. Picking a row closes the sheet.
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import {
  collectionPieces,
  scoreCount,
  starredCollections,
  type Piece,
} from '@piano-staff/core'
import { openNewCollection, useCollections } from '@/features/collections'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'

const open = defineModel<boolean>('open', { required: true })

const { list: collections } = useCollections()
const starred = computed(() => starredCollections(collections.value))
// the pieces in the library, so a row counts only the scores still there
const { scores } = useAdapters()
const pieces = ref<Piece[]>([])
watch([open, libraryChanges], async () => {
  if (open.value) pieces.value = await scores.list()
})

function newCollection() {
  open.value = false
  openNewCollection()
}
</script>

<template>
  <BottomSheet v-model:open="open" title="Collections">
    <template v-if="starred.length">
      <p class="text-meta font-semibold text-ink-2">Starred</p>
      <ul class="divide-y divide-hair">
        <li v-for="c in starred" :key="c.id">
          <RouterLink
            :to="{ name: 'collection', params: { collection: c.id } }"
            class="flex min-h-14 items-center gap-3 rounded-control py-1.5 transition-colors duration-150 active:bg-thumb"
            @click="open = false"
          >
            <span
              class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft"
            >
              <Icon name="bookmark" :size="18" class="text-accent" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="line-clamp-2 text-title wrap-break-word text-ink">{{
                c.name
              }}</span>
              <span class="block text-meta text-ink-2">{{
                scoreCount(collectionPieces(c, pieces).length)
              }}</span>
            </span>
            <Icon name="chevron-right" :size="16" class="shrink-0 text-ink-2" />
          </RouterLink>
        </li>
      </ul>
    </template>
    <p v-else class="pb-3 text-control text-ink-2">
      Star a collection to keep it here
    </p>
    <RouterLink
      to="/collections"
      class="flex h-14 items-center gap-3 border-t border-hair transition-colors duration-150 active:bg-thumb"
      @click="open = false"
    >
      <span class="grid size-9 shrink-0 place-items-center text-ink">
        <Icon name="bookmark" :size="20" />
      </span>
      <span class="flex-1 text-title text-ink">All collections</span>
      <span class="text-meta text-ink-2">{{ collections.length }}</span>
      <Icon name="chevron-right" :size="16" class="shrink-0 text-ink-2" />
    </RouterLink>
    <button
      type="button"
      class="flex h-14 w-full items-center gap-3 rounded-control text-title font-medium text-accent transition-colors duration-150 active:bg-thumb"
      @click="newCollection"
    >
      <span class="grid size-9 shrink-0 place-items-center">
        <Icon name="plus" :size="20" />
      </span>
      New collection…
    </button>
  </BottomSheet>
</template>
