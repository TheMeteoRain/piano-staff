<script setup lang="ts">
// The Collections screen (FEATURES.md › Organising the Library › The
// Collections screen): the title, how many collections there are, New
// collection, and each collection as a small fan of its first pages over its
// name and how many scores it holds, oldest first. The fan and the name open
// it, and the fan spreads under the pointer. Beside the name a star (starred
// ones list under Collections in the sidebar and rail, and in the phone
// tab's sheet) and, except on a phone, a ⋯ menu (Open, Rename in place,
// Delete collection), shown on hover with a pointer and always on touch.
// Deleting one, here or on its own page, shows
// the toast with Undo. With no collections a card says what they
// are for.
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  collectionNamed,
  collectionPieces,
  collectionsSummary,
  scoreCount,
  type Collection,
  type Piece,
} from '@piano-staff/core'
import { FirstPage, pieceMusic } from '@/entities/music'
import { openNewCollection, useCollections } from '@/features/collections'
import { useDelete } from '@/features/move-stage'
import { ProfileButton } from '@/widgets/app-nav'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { useOnPhone } from '@/shared/lib/on-phone'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { MoreMenu, type MenuItem } from '@/shared/ui/more-menu'

const router = useRouter()
const { scores, exporter } = useAdapters()
const { list: collections, loaded, rename, star } = useCollections()
const { deleteCollection } = useDelete()
const phone = useOnPhone()

// the pieces in the library, so a row counts only the scores still there
const pieces = ref<Piece[]>([])
watch(libraryChanges, async () => (pieces.value = await scores.list()), {
  immediate: true,
})
const count = (c: Collection) => collectionPieces(c, pieces.value).length
// the first piece lies on top, so it is drawn last
const FANS = [
  [''],
  ['-translate-x-6 -rotate-4', 'translate-x-6 rotate-4'],
  [
    '-translate-x-[46px] -rotate-7 pointer-fine:group-hover:-translate-x-[62px] pointer-fine:group-hover:-rotate-10',
    'translate-x-[46px] rotate-7 pointer-fine:group-hover:translate-x-[62px] pointer-fine:group-hover:rotate-10',
    '',
  ],
]
function fan(c: Collection) {
  const [top, ...under] = collectionPieces(c, pieces.value).slice(0, 3)
  if (!top) return []
  return [...under, top].map((piece, i, all) => ({ piece, turn: FANS[all.length - 1]![i]! }))
}

const open = (c: Collection) =>
  void router.push({ name: 'collection', params: { collection: c.id } })

// renaming a row's collection in place of its name: Enter saves, Esc or
// leaving the field cancels; a name in use says so and isn't saved
const renaming = ref<string>()
const newName = ref('')
const nameTaken = computed(() =>
  renaming.value && collectionNamed(collections.value, newName.value, renaming.value)
    ? `There's already a collection called ${newName.value.trim()}`
    : '',
)
async function startRenaming(c: Collection) {
  newName.value = c.name
  renaming.value = c.id
  await nextTick()
  document.querySelector<HTMLInputElement>('#collection-name')?.select()
}
async function saveName(c: Collection) {
  if (renaming.value !== c.id || !newName.value.trim() || nameTaken.value) return
  renaming.value = undefined
  if (newName.value.trim() !== c.name) await rename(c, newName.value)
}
const menu = (c: Collection): MenuItem[] => [
  { icon: 'play', label: 'Open', run: () => open(c) },
  { icon: 'pencil', label: 'Rename', run: () => void startRenaming(c) },
  {
    icon: 'trash-2',
    label: 'Delete collection',
    group: true,
    warn: true,
    run: () => void deleteCollection(c),
  },
]
</script>

<template>
  <div class="flex flex-col pb-4">
    <header class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3">
      <h1 class="col-start-1 text-display">Collections</h1>
      <div
        class="col-start-2 row-start-1 flex items-center gap-3 @sidebar/shell:row-span-2"
      >
        <ProfileButton />
        <Button
          v-if="collections.length > 0"
          kind="primary"
          size="touch"
          icon="plus"
          label="New collection"
          class="w-11 gap-0 px-0 @rail/shell:w-auto @rail/shell:gap-2 @rail/shell:px-4 @sidebar/shell:h-10 [&>span]:sr-only @rail/shell:[&>span]:not-sr-only"
          @press="openNewCollection()"
        />
      </div>
      <p v-if="loaded" class="col-span-2 col-start-1 mt-2 text-body text-ink-2 @sidebar/shell:col-span-1">
        {{ collectionsSummary(collections.length) }}
      </p>
    </header>

    <template v-if="loaded">
      <section
        v-if="collections.length === 0"
        class="mt-6 flex flex-col items-center rounded-card border border-hair bg-card px-6 py-12 text-center shadow-rest @rail/shell:mt-8 @rail/shell:py-[70px]"
      >
        <span
          class="grid size-12 place-items-center rounded-card bg-accent-soft text-accent"
        >
          <Icon name="bookmark" :size="22" />
        </span>
        <h2 class="mt-4 text-section text-ink">No collections yet</h2>
        <p class="mt-2 max-w-[380px] text-control text-pretty text-ink-2">
          Keep scores together, like a recital programme or everything for an exam.
          A score can be in several collections.
        </p>
        <Button
          icon="plus"
          label="New collection"
          size="touch"
          class="mt-5"
          @press="openNewCollection()"
        />
      </section>

      <ul
        v-else
        aria-label="Collections"
        class="mt-6 grid grid-cols-[repeat(auto-fill,minmax(min(270px,100%),1fr))] gap-x-7 gap-y-8 @rail/shell:mt-8"
      >
        <li v-for="c in collections" :key="c.id" class="group relative min-w-0">
          <component
            :is="renaming === c.id ? 'div' : RouterLink"
            :to="
              renaming === c.id
                ? undefined
                : { name: 'collection', params: { collection: c.id } }
            "
            :aria-label="renaming === c.id ? undefined : `${c.name}, ${scoreCount(count(c))}`"
            class="block rounded-card"
          >
            <span aria-hidden="true" class="relative block h-[222px] @rail/shell:h-[236px]">
              <span
                v-if="fan(c).length === 0"
                class="absolute bottom-1.5 left-1/2 grid h-[200px] w-[150px] -translate-x-1/2 place-items-center rounded-xs border-[1.5px] border-dashed border-hair-strong text-ink-2"
                ><Icon name="bookmark" :size="22"
              /></span>
              <FirstPage
                v-for="{ piece, turn } in fan(c)"
                :key="piece.id"
                :music="pieceMusic(piece, { scores, exporter })"
                :title="piece.title"
                :composer="piece.composer"
                :class="turn"
                class="absolute bottom-1.5 left-[calc(50%-75px)] h-[200px] w-[150px] origin-[50%_120%] transition-transform duration-350 ease-[cubic-bezier(.16,1,.3,1)]"
              />
            </span>
            <span v-if="renaming !== c.id" class="mt-3 block px-20 text-center">
              <span class="block text-title break-words text-ink">{{ c.name }}</span>
              <span class="block text-meta text-ink-2">{{ scoreCount(count(c)) }}</span>
            </span>
          </component>
          <form
            v-if="renaming === c.id"
            class="mx-auto mt-2 max-w-[260px] text-center"
            @submit.prevent="saveName(c)"
          >
            <input
              id="collection-name"
              v-model="newName"
              aria-label="Collection name"
              :aria-invalid="!!nameTaken"
              :aria-describedby="nameTaken ? 'collection-name-error' : undefined"
              class="block h-9 w-full min-w-0 rounded-control border border-accent bg-card px-2 text-center text-title text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:border-warn"
              @keydown.esc.prevent="renaming = undefined"
              @blur="renaming = undefined"
            />
            <p
              v-if="nameTaken"
              id="collection-name-error"
              class="mt-1 text-meta font-semibold text-warn"
            >
              {{ nameTaken }}
            </p>
            <p v-else class="mt-1 text-meta text-ink-2">{{ scoreCount(count(c)) }}</p>
          </form>
          <div
            v-else
            class="absolute top-[230px] right-0 flex items-center @rail/shell:top-[244px]"
          >
            <button
              type="button"
              :aria-label="`Star ${c.name}`"
              :aria-pressed="!!c.starredAt"
              :class="[
                'grid size-8 shrink-0 place-items-center rounded-control transition-[color,background-color,opacity] duration-150 pointer-coarse:size-11 pointer-fine:hover:bg-accent-soft',
                c.starredAt
                  ? 'text-accent'
                  : 'text-ink-2 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:hover:text-ink pointer-fine:focus-visible:opacity-100',
              ]"
              @click="star(c, !c.starredAt)"
            >
              <Icon
                name="star"
                :size="phone ? 20 : 16"
                :fill="c.starredAt ? 'currentColor' : 'none'"
              />
            </button>
            <span
              v-if="!phone"
              class="pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-within:opacity-100 pointer-fine:has-[[data-state=open]]:opacity-100"
            >
              <MoreMenu :label="`More for ${c.name}`" :items="menu(c)" :width="220" />
            </span>
          </div>
        </li>
      </ul>
    </template>

  </div>
</template>
