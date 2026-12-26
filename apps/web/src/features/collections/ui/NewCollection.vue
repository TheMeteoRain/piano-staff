<script setup lang="ts">
// Naming a new collection (FEATURES.md › Organising the Library ›
// Collections › New collection). A 480px dialog: the Name
// field (focused), a line about collections, and the footer note with
// Cancel and Create (44px on touch). On phone a sheet: the name field (48px), the line and
// a full-width Create. Create is disabled
// while the name is empty or already in use, which the field's error names.
// Opened with pieces (Add to collection › New collection…) the collection
// is made with them in it and the page stays where it was; opened on its
// own it is made empty and opens.
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { addingLines, collectionNamed, NameTaken } from '@piano-staff/core'
import { useOnPhone } from '@/shared/lib/on-phone'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { useCollections, useNewCollectionRequest } from '../model/collections'

const request = useNewCollectionRequest()
const { list, create } = useCollections()
const router = useRouter()
const phone = useOnPhone()

const open = computed({
  get: () => request.value !== undefined,
  set: (on) => {
    if (!on) request.value = undefined
  },
})
const name = ref('')
const field = useTemplateRef<HTMLInputElement>('field')
watch(open, async (now) => {
  if (!now) return
  name.value = ''
  await nextTick()
  field.value?.focus()
})

const adding = computed(() =>
  request.value?.length ? addingLines(request.value.map((p) => p.title)) : undefined,
)
const taken = computed(() => collectionNamed(list.value, name.value))
const error = computed(() =>
  taken.value ? `There's already a collection called ${name.value.trim()}` : '',
)
const ready = computed(() => !!name.value.trim() && !taken.value)

async function submit() {
  if (!ready.value) return
  const pieces = request.value ?? []
  try {
    const made = await create(name.value, pieces)
    request.value = undefined
    if (pieces.length === 0)
      void router.push({ name: 'collection', params: { collection: made.id } })
  } catch (e) {
    // another tab took the name meanwhile: the list now shows it in use
    if (!(e instanceof NameTaken)) throw e
  }
}
</script>

<template>
  <BottomSheet
    v-if="phone"
    v-model:open="open"
    title="New collection"
    title-class="mb-1 text-title font-bold"
  >
    <form @submit.prevent="submit">
      <p v-if="adding" class="mb-3 text-meta text-ink-2">{{ adding.into }}</p>
      <input
        ref="field"
        v-model="name"
        aria-label="Name"
        aria-required="true"
        :aria-invalid="!!error"
        :aria-describedby="error ? 'new-collection-error' : undefined"
        enterkeyhint="done"
        class="block h-12 w-full rounded-control border border-hair-strong bg-card px-3.5 text-title font-medium text-ink outline-none focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:border-warn"
      />
      <p
        v-if="error"
        id="new-collection-error"
        class="mt-2 text-meta font-semibold text-warn"
      >
        {{ error }}
      </p>
      <p v-if="!adding" class="mt-3 text-meta text-ink-2">
        A score can be in several collections. Deleting a collection doesn’t delete its
        scores.
      </p>
      <Button
        :label="adding ? 'Create and add' : 'Create'"
        size="touch"
        :disabled="!ready"
        class="mt-4 w-full"
        @press="submit"
      />
    </form>
  </BottomSheet>
  <Dialog v-else v-model:open="open" title="New collection" :width="480">
    <form id="new-collection" @submit.prevent="submit">
      <label class="block text-meta font-semibold text-ink-2">
        Name
        <input
          ref="field"
          v-model="name"
          aria-required="true"
          :aria-invalid="!!error"
          :aria-describedby="error ? 'new-collection-error' : undefined"
          class="mt-1.5 block h-11 w-full rounded-control border border-hair-strong bg-card px-3 text-body font-medium text-ink outline-none focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:border-warn"
        />
      </label>
      <p
        v-if="error"
        id="new-collection-error"
        class="mt-2 text-meta font-semibold text-warn"
      >
        {{ error }}
      </p>
      <p class="mt-4 text-meta text-ink-2">
        {{
          adding
            ? `${adding.into}. A score can be in several collections.`
            : 'A score can be in several collections. Deleting a collection doesn’t delete its scores.'
        }}
      </p>
    </form>
    <template #footer>
      <p class="me-auto text-meta text-ink-2">
        {{ adding ? adding.adds : 'Shows in Collections' }}
      </p>
      <Button
        kind="ghost"
        label="Cancel"
        class="pointer-coarse:h-11"
        @press="open = false"
      />
      <Button
        label="Create"
        :disabled="!ready"
        class="pointer-coarse:h-11"
        @press="submit"
      />
    </template>
  </Dialog>
</template>
