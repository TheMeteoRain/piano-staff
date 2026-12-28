<script setup lang="ts">
// Sidebar from a "rail" wide shell: the 72px icon rail, then from "sidebar"
// width the full 224px sidebar, with the app's name beside its mark,
// which lead to the Library
// (DESIGN.md, Navigation). The sidebar shows
// how many pieces the library holds, read again on every navigation and
// import, and how many collections there are. The starred collections list
// under Collections, in the order they were starred (initials tiles in the
// rail); an open starred collection is the current item and Collections
// steps back. As a `drawer` (AppTopBar) it is the full sidebar at any
// width, on an opaque ground so the page never shows through.
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { initials, starredCollections } from '@piano-staff/core'
import { useCollections } from '@/features/collections'
import { usePhotoJob } from '@/features/import-score'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { usePreference } from '@/shared/lib/preferences'
import { Avatar } from '@/shared/ui/avatar'
import { BrandMark } from '@/shared/ui/brand-mark'
import { Icon } from '@/shared/ui/icon'
import { MAIN_ITEMS, SETTINGS_ITEM } from '../model/items'
import NavLink from './NavLink.vue'
import UpdateButton from './UpdateButton.vue'

defineProps<{ drawer?: boolean }>()

const name = usePreference('profileName')
const letters = computed(() => initials(name.value) || undefined)

const { scores } = useAdapters()
const route = useRoute()
const pieceIds = ref(new Set<string>())
const pieces = computed(() => pieceIds.value.size)
watch(
  [() => route.fullPath, libraryChanges],
  async () =>
    (pieceIds.value = new Set((await scores.list()).map((p) => p.id))),
  { immediate: true },
)
const { list: collections } = useCollections()
const starred = computed(() => starredCollections(collections.value))
const opened = computed(() =>
  route.name === 'collection' ? String(route.params.collection) : undefined,
)
const openStarred = computed(() => starred.value.some((c) => c.id === opened.value))
// pieces still in the library
const counted = (ids: string[]) =>
  ids.filter((id) => pieceIds.value.has(id)).length
// photos being read or waiting to be opened
const job = usePhotoJob()
const reading = computed(() =>
  job.value?.status === 'reading'
    ? job.value.progress.share
    : job.value
      ? 1
      : undefined,
)
</script>

<template>
  <aside
    :data-side="drawer ? 'full' : undefined"
    :class="
      drawer
        ? 'flex h-full overflow-y-auto [background:linear-gradient(var(--side),var(--side)),var(--ground)]'
        : 'hidden bg-side @rail/shell:flex'
    "
    class="relative z-10 w-[72px] shrink-0 flex-col items-center border-r border-hair px-3 pt-6 pb-6 full-side:w-[224px] full-side:items-stretch full-side:px-3.5 full-side:pb-5"
  >
    <RouterLink
      to="/"
      aria-label="Musical Sight"
      class="relative mb-[26px] flex w-fit items-center gap-2.5 rounded-control after:absolute after:-inset-1.5 full-side:mx-[9px]"
    >
      <BrandMark />
      <span
        class="hidden font-bold tracking-[-0.01em] whitespace-nowrap text-ink full-side:inline"
        >Musical Sight</span
      >
    </RouterLink>
    <nav aria-label="Main" class="flex flex-col gap-0.5">
      <NavLink
        v-for="item in MAIN_ITEMS"
        :key="item.to"
        :to="item.to"
        :label="item.label"
        :count="
          item.to === '/'
            ? pieces
            : item.to === '/collections'
              ? collections.length
              : undefined
        "
        :reading="item.to === '/' ? reading : undefined"
        :current="item.to === '/collections' && openStarred ? false : undefined"
      >
        <template #icon
          ><component :is="item.icon" :stroke-width="1.8"
        /></template>
      </NavLink>
      <NavLink
        v-for="c in starred"
        :key="c.id"
        nested
        :to="`/collections/${c.id}`"
        :label="c.name"
        :count="counted(c.pieceIds)"
        :current="opened === c.id"
      >
        <template #icon>
          <span
            aria-hidden="true"
            class="grid size-7 place-items-center rounded-xs bg-thumb text-tab font-bold text-ink-2 group-aria-[current=page]:bg-accent group-aria-[current=page]:text-on-accent full-side:hidden"
            >{{ initials(c.name) }}</span
          >
          <Icon name="bookmark" :size="16" class="hidden full-side:block" />
        </template>
      </NavLink>
    </nav>
    <div class="mt-auto flex flex-col gap-1 full-side:gap-0.5">
      <UpdateButton />
      <NavLink to="/profile" :label="name || 'Profile'">
        <template #icon>
          <Avatar :initials="letters" size="M" class="full-side:hidden" />
          <Avatar
            :initials="letters"
            size="S"
            class="hidden! full-side:inline-grid!"
          />
        </template>
      </NavLink>
      <NavLink :to="SETTINGS_ITEM.to" :label="SETTINGS_ITEM.label">
        <template #icon
          ><component :is="SETTINGS_ITEM.icon" :stroke-width="1.8"
        /></template>
      </NavLink>
    </div>
  </aside>
</template>
