<script setup lang="ts">
// Stars a collection, which then lists in the Collections tab's sheet.
import type { Collection } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import { useCollections } from '../model/collections'

defineProps<{ collection: Collection }>()
const { star } = useCollections()
</script>

<template>
  <GridLayout
    class="star-button"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="`Star ${collection.name}`"
    :accessibilityState="collection.starredAt ? 'checked' : 'unchecked'"
    @tap="star(collection, !collection.starredAt)"
  >
    <Image
      v-if="collection.starredAt"
      src="~/images/star-filled.png"
      class="star-button-filled"
    />
    <Icon v-else name="star" :size="20" class="star-button-off" />
  </GridLayout>
</template>

<style>
.star-button {
  width: 44;
  height: 44;
  border-radius: 8;
  horizontal-align: right;
  vertical-align: top;
}
.star-button-off {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink-2);
}
.star-button-filled {
  width: 20;
  height: 20;
  horizontal-align: center;
  vertical-align: center;
  tint-color: var(--accent);
}
</style>
