<script setup lang="ts">
// The tab bar on a phone (useOnPhone): the four places, frosted
// over the light field, above the home indicator. While photos are read
// (or wait to be opened), a dot on the Library icon, away from the
// Library itself (its pending card shows the reading there). Collections
// opens its sheet over the page (the starred collections, All collections,
// New collection…) and looks current while a collection route is open; with
// none starred it goes to the Collections screen.
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { starredCollections } from '@piano-staff/core'
import { useCollections } from '@/features/collections'
import { usePhotoJob } from '@/features/import-score'
import { MAIN_ITEMS } from '../model/items'
import CollectionsSheet from './CollectionsSheet.vue'

const job = usePhotoJob()
const PLACES = MAIN_ITEMS.filter((i) => i.to !== '/collections')
const COLLECTIONS = MAIN_ITEMS.find((i) => i.to === '/collections')!
const route = useRoute()
const inCollections = computed(() => route.path.startsWith('/collections'))
const sheet = ref(false)
const { list: collections } = useCollections()
const none = computed(() => !starredCollections(collections.value).length)
const TAB =
  'flex min-h-11 flex-1 flex-col items-center justify-center gap-[3px] text-tab font-medium text-ink-2 transition-[color,background-color] duration-150 pointer-fine:not-aria-[current=page]:hover:text-ink aria-[current=page]:font-semibold aria-[current=page]:text-accent'
</script>

<template>
  <nav
    aria-label="Main"
    class="absolute inset-x-0 bottom-0 z-20 flex h-[calc(49px+env(safe-area-inset-bottom))] border-t border-hair bg-tabbar px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-[20px] backdrop-saturate-[1.4]"
  >
    <RouterLink
      v-for="item in PLACES"
      :key="item.to"
      v-slot="{ href, navigate, isActive }"
      :to="item.to"
      custom
    >
      <a
        :href="href"
        :aria-current="isActive ? 'page' : undefined"
        :class="TAB"
        @click="navigate"
      >
        <span class="relative">
          <component
            :is="item.icon"
            class="size-6"
            :stroke-width="1.8"
            aria-hidden="true"
          />
          <span
            v-if="item.to === '/' && job && !isActive"
            class="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-accent ring-2 ring-card"
          />
        </span>
        {{ item.label
        }}<span v-if="item.to === '/' && job && !isActive" class="sr-only"
          >, transcribing photos</span
        >
      </a>
    </RouterLink>
    <component
      :is="none ? RouterLink : 'button'"
      :to="none ? COLLECTIONS.to : undefined"
      :type="none ? undefined : 'button'"
      :aria-haspopup="none ? undefined : 'dialog'"
      :aria-expanded="none ? undefined : sheet"
      :aria-current="inCollections ? 'page' : undefined"
      :class="TAB"
      @click="sheet = !none"
    >
      <component
        :is="COLLECTIONS.icon"
        class="size-6"
        :stroke-width="1.8"
        aria-hidden="true"
      />
      {{ COLLECTIONS.label }}
    </component>
    <CollectionsSheet v-model:open="sheet" />
  </nav>
</template>
