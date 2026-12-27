<script setup lang="ts">
// Phone tab bar: the four places over the home indicator, as on web.
// Collections opens its sheet over the page (the starred collections, All
// collections, New collection…), or its page with none starred, and looks
// current while the Collections tab shows.
import { ref } from 'nativescript-vue'
import { starredCollections } from '@piano-staff/core'
import { useCollections } from '@/features/collections'
import { Icon } from '@/shared/ui/icon'
import { TABS, type Tab } from '../model/tabs'
import CollectionsSheet from './CollectionsSheet.vue'

defineProps<{ active: Tab['id'] }>()
const columns = TABS.map(() => '*').join(', ')
const emit = defineEmits<{ select: [id: Tab['id']] }>()
const sheet = ref(false)
const { list: collections } = useCollections()
const tap = (id: Tab['id']) =>
  id === 'collections' && starredCollections(collections.value).length > 0
    ? (sheet.value = true) : emit('select', id)
</script>

<template>
  <!-- Android: the bar pads itself above the gesture area; its background runs under it -->
  <GridLayout
    :columns="columns"
    class="tab-bar"
    androidOverflowEdge="all-but-bottom"
  >
    <StackLayout
      v-for="(tab, i) in TABS"
      :key="tab.id"
      :col="i"
      :class="['tab', { active: tab.id === active }]"
      :accessibilityLabel="tab.label"
      :testID="`tab-${tab.id}`"
      accessibilityRole="tab"
      :accessibilityState="tab.id === active ? 'selected' : 'unselected'"
      @tap="tap(tab.id)"
    >
      <Icon :name="tab.icon" :size="24" class="tab-icon" />
      <Label :text="tab.label" class="tab-label" />
    </StackLayout>
    <CollectionsSheet v-model:open="sheet" />
  </GridLayout>
</template>
