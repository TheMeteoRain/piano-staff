<script setup lang="ts">
// The picked piece in place of the list, as on the web phone: its first
// page, with the others to turn to (each drawn only when asked for), then
// all that is known of it. The slot comes first. Its head says where
// the learner is in it (`where`) and which piece of the list it is, and holds
// the `actions` slot.
import { computed, ref, watch } from 'nativescript-vue'
import { Screen } from '@nativescript/core'
import type { Fact, Piece } from '@piano-staff/core'
import { FactList, loadFacts, usePicture } from '@/entities/piece'
import { useAdapters } from '@/shared/adapters'
import { Button } from '@/shared/ui/button'

const props = defineProps<{ piece: Piece; at: number; count: number; where?: string }>()
const emit = defineEmits<{ close: [] }>()
const adapters = useAdapters()
const { src: first, failed, dark, paperClass } = usePicture(
  () => props.piece,
  'page',
)
const WIDTH = Screen.mainScreen.widthDIPs - 34

const facts = ref<Fact[]>([])
/** the page shown, from 0; how many there are, once one after the first was
 * asked for */
const page = ref(0)
const pages = ref<number>()
const sheet = ref('')
const turning = ref(false)
const lost = ref(false)
const key = () => `${props.piece.id}:${props.piece.scoreHash}:${props.piece.edits}`
watch(
  key,
  async (mine) => {
    page.value = 0
    pages.value = undefined
    turning.value = false
    lost.value = false
    facts.value = []
    try {
      const list = await loadFacts(props.piece, adapters)
      if (mine === key()) facts.value = list
    } catch (error) {
      console.warn('Could not list a score’s details', error)
    }
  },
  { immediate: true },
)
async function turn(by: 1 | -1) {
  const to = page.value + by
  if (turning.value || to < 0 || (pages.value && to >= pages.value)) return
  if (to === 0) return void (page.value = 0)
  const mine = key()
  turning.value = true
  lost.value = false
  try {
    const drawn = await adapters.thumbnails.sheet(props.piece, to, {
      dark: dark.value,
    })
    if (mine !== key()) return
    pages.value = drawn.pages
    if (to >= drawn.pages) return
    sheet.value = drawn.src
    page.value = to
  } catch (error) {
    console.warn('Could not draw a page', error)
    if (mine === key()) lost.value = true
  } finally {
    if (mine === key()) turning.value = false
  }
}
const label = computed(() =>
  lost.value
    ? 'Couldn’t be loaded'
    : pages.value
      ? `Page ${page.value + 1} of ${pages.value}`
      : 'Page 1',
)
</script>

<template>
  <GridLayout rows="auto, *" class="glance" :accessibilityLabel="`Preview of ${piece.title}`">
    <GridLayout columns="*, auto, auto, auto" class="glance-bar">
      <Label v-if="where" :text="where" maxLines="1" class="glance-where" />
      <Label
        :col="where ? 1 : 0"
        :text="at >= 0 ? `${at + 1} of ${count}` : ''"
        class="glance-which"
      />
      <GridLayout col="2" class="glance-actions"><slot name="actions" /></GridLayout>
      <Button
        col="3"
        kind="icon-plain"
        icon="x"
        label="Close preview"
        @press="emit('close')"
      />
    </GridLayout>
    <ScrollView row="1">
      <StackLayout class="glance-body">
        <slot />
        <StackLayout :class="['glance-page', paperClass]">
          <template v-if="page === 0">
            <Label :text="piece.title" textWrap="true" class="glance-name" />
            <Label
              v-if="piece.composer"
              :text="piece.composer"
              textWrap="true"
              class="glance-by"
            />
          </template>
          <Image
            v-if="page > 0 || first"
            :src="page > 0 ? sheet : first"
            :width="WIDTH - 24"
            stretch="aspectFit"
            accessible="true"
            :accessibilityLabel="`${label} of ${piece.title}`"
          />
          <Label
            v-else
            :text="failed ? 'This page couldn’t be loaded.' : ''"
            class="glance-wait"
          />
        </StackLayout>
        <GridLayout
          v-if="first && pages !== 1"
          columns="44, 130, 44"
          class="glance-pager"
          accessibilityLabel="Pages"
        >
          <Button
            kind="icon-plain"
            icon="chevron-left"
            label="Previous page"
            :disabled="page === 0"
            @press="turn(-1)"
          />
          <Label
            col="1"
            :text="label"
            class="glance-pages"
            accessibilityLiveRegion="1"
          />
          <Button
            col="2"
            kind="icon-plain"
            icon="chevron-right"
            :label="lost ? 'Try again' : 'Next page'"
            :loading="turning"
            :disabled="page + 1 === pages"
            @press="turn(1)"
          />
        </GridLayout>
        <FactList :facts="facts" class="glance-facts" />
      </StackLayout>
    </ScrollView>
  </GridLayout>
</template>

<style>
.glance {
  background-color: var(--ground);
}
.glance-bar {
  height: 52;
  margin: 0 8 0 16;
}
.glance-where {
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--ink);
}
.glance-actions {
  margin-left: 8;
  vertical-align: center;
}
.glance-which {
  vertical-align: center;
  font-size: 15;
  color: var(--ink-2);
}
.glance-body {
  padding: 0 16 24 16;
}
.glance-page {
  padding: 20 12;
  border-radius: 4;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.glance-name {
  text-align: center;
  font-family: Figtree-Bold;
  font-size: 20;
  letter-spacing: -0.01;
  color: var(--ink);
}
.glance-by {
  margin: 4 0 12 0;
  text-align: center;
  font-size: 13;
  color: var(--ink-2);
}
.glance-wait {
  height: 420;
  padding-top: 40;
  text-align: center;
  font-size: 14;
  color: var(--ink-2);
}
.glance-pager {
  margin-top: 12;
  horizontal-align: center;
}
.glance-pages {
  text-align: center;
  vertical-align: center;
  font-size: 13;
  color: var(--ink-2);
}
.glance-facts {
  margin-top: 16;
}
</style>
