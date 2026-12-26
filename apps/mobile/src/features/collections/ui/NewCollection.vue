<script setup lang="ts">
// Naming a new collection (FEATURES.md › Organising the Library ›
// Collections › New collection), a sheet as on the web phone: the name field
// (48pt, focused), a line about collections, and a full-width Create,
// disabled while the name is empty or already in use, which the field's
// error names. Opened with pieces (Add to collection › New collection…) the
// collection is made with them in it, the button reads Create and add, and
// the page stays where it was; opened on its own it is made empty and opens.
// The app shell holds the one instance.
import { computed, ref, watch } from 'nativescript-vue'
import type { PropertyChangeData, TextField } from '@nativescript/core'
import { addingLines, collectionNamed, NameTaken } from '@piano-staff/core'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { useCollections, useNewCollectionRequest } from '../model/collections'
import { openCollection } from '../model/open'

const request = useNewCollectionRequest()
const { list, create } = useCollections()

const open = computed({
  get: () => request.value !== undefined,
  set: (on) => {
    if (!on) request.value = undefined
  },
})
const name = ref('')
watch(open, (now) => now && (name.value = ''))

const adding = computed(() =>
  request.value?.length
    ? addingLines(request.value.map((p) => p.title))
    : undefined,
)
const error = computed(() =>
  collectionNamed(list.value, name.value)
    ? `There's already a collection called ${name.value.trim()}`
    : '',
)
const ready = computed(() => !!name.value.trim() && !error.value)

async function submit() {
  if (!ready.value) return
  const pieces = request.value ?? []
  try {
    const made = await create(name.value, pieces)
    request.value = undefined
    if (pieces.length === 0) openCollection(made.id)
  } catch (e) {
    // the name was taken meanwhile: the list now shows it in use
    if (!(e instanceof NameTaken)) throw e
  }
}
// the field takes focus as the sheet shows, so the keyboard comes up
const focus = (e: { object: TextField }) =>
  setTimeout(() => e.object.focus(), 150)
</script>

<template>
  <BottomSheet v-model:open="open">
    <StackLayout>
      <Label text="New collection" class="new-collection-title" />
      <Label
        v-if="adding"
        :text="adding.into"
        textWrap="true"
        class="new-collection-meta new-collection-into"
      />
      <TextField
        :text="name"
        accessibilityLabel="Name"
        returnKeyType="done"
        autocapitalizationType="sentences"
        :class="['new-collection-field', { invalid: !!error }]"
        @loaded="focus"
        @textChange="(e: PropertyChangeData) => (name = String(e.value))"
        @returnPress="submit"
      />
      <Label
        v-if="error"
        :text="error"
        textWrap="true"
        class="new-collection-error"
      />
      <Label
        v-if="!adding"
        text="A score can be in several collections. Deleting a collection doesn’t delete its scores."
        textWrap="true"
        class="new-collection-meta new-collection-line"
      />
      <Button
        :label="adding ? 'Create and add' : 'Create'"
        :disabled="!ready"
        class="new-collection-create"
        @press="submit"
      />
    </StackLayout>
  </BottomSheet>
</template>

<style>
.new-collection-title {
  margin-bottom: 4;
  font-family: Figtree-Bold;
  font-size: 16;
  color: var(--ink);
}
.new-collection-meta {
  font-size: 13;
  color: var(--ink-2);
}
.new-collection-into {
  margin-bottom: 12;
}
.new-collection-field {
  height: 48;
  margin-top: 8;
  padding: 0 14;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--card);
  font-family: Figtree-Medium;
  font-size: 16;
  color: var(--ink);
}
.new-collection-field:focus {
  border-color: var(--accent);
}
.new-collection-field.invalid {
  border-color: var(--warn);
}
.new-collection-error {
  margin-top: 8;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--warn);
}
.new-collection-line {
  margin-top: 12;
}
.new-collection-create {
  margin-top: 16;
}
</style>
