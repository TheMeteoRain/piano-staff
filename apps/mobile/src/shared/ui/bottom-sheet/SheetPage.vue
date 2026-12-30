<script setup lang="ts">
// The modal page a BottomSheet opens: a scrim over the screen and the sheet
// at the bottom (card, 12pt top corners, grab handle, Raised shadow). A tap
// on the scrim or a pull down closes it. A sheet too
// tall for the screen ends below the status bar; a ScrollView in it scrolls.
import type { AndroidActivityBackPressedEventData } from '@nativescript/core'
import { getCurrentInstance, watch } from 'nativescript-vue'
import { fillModalPage, type ModalState } from '../../lib/modal'
import { Button } from '../button'

const props = defineProps<{ state: ModalState }>()
const app = getCurrentInstance()!.appContext
const closeModal = () => app.config.globalProperties.$closeModal(undefined)
watch(
  () => props.state.open,
  (open) => open || closeModal(),
)
function onSystemBack(e: AndroidActivityBackPressedEventData) {
  if (!props.state.onBack) return
  e.cancel = true
  props.state.onBack()
}
const Content = () => props.state.content()
</script>

<template>
  <Page
    actionBarHidden="true"
    androidOverflowEdge="dont-apply"
    @shownModally="fillModalPage"
    @activityBackPressed="onSystemBack"
  >
    <GridLayout rows="*, auto" class="sheet-scrim">
      <StackLayout
        row="0"
        accessible="true"
        accessibilityRole="button"
        accessibilityLabel="Close"
        @tap="closeModal"
      />
      <SheetView
        row="1"
        class="sheet"
        androidOverflowEdge="all-but-bottom"
        @pulledAway="closeModal"
      >
        <StackLayout class="sheet-grab" />
        <GridLayout v-if="state.title" columns="auto, *">
          <Button
            v-if="state.onBack"
            col="0"
            kind="icon-plain"
            size="touch"
            icon="chevron-left"
            label="Back"
            class="sheet-back"
            @press="state.onBack()"
          />
          <Label col="1" :text="state.title" class="sheet-title" />
        </GridLayout>
        <Content />
      </SheetView>
    </GridLayout>
  </Page>
</template>

<style>
.sheet-scrim {
  background-color: var(--scrim);
}
.sheet {
  padding: 8 16 34 16;
  border-radius: 12 12 0 0;
  border-top-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.sheet-grab {
  width: 36;
  height: 5;
  margin-bottom: 10;
  border-radius: 3;
  background-color: var(--hair-strong);
  horizontal-align: center;
}
.sheet-back {
  margin: -8 0 4 -12;
}
.sheet-title {
  margin-bottom: 12;
  font-family: Figtree-Bold;
  font-size: 22;
  letter-spacing: -0.02;
  color: var(--ink);
}
</style>
