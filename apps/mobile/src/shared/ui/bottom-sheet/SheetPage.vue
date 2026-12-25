<script setup lang="ts">
// The modal page a BottomSheet opens: a scrim over the screen and the sheet
// at the bottom (card, 12pt top corners, grab handle, Raised shadow). A tap
// on the scrim closes it.
import { getCurrentInstance, watch } from 'nativescript-vue'
import { fillModalPage, type ModalState } from '../../lib/modal'

const props = defineProps<{ state: ModalState }>()
const app = getCurrentInstance()!.appContext
const closeModal = () => app.config.globalProperties.$closeModal(undefined)
watch(
  () => props.state.open,
  (open) => open || closeModal(),
)
const Content = () => props.state.content()
</script>

<template>
  <Page
    actionBarHidden="true"
    androidOverflowEdge="dont-apply"
    @shownModally="fillModalPage"
  >
    <GridLayout rows="*, auto" class="sheet-scrim">
      <StackLayout
        row="0"
        accessible="true"
        accessibilityRole="button"
        accessibilityLabel="Close"
        @tap="closeModal"
      />
      <StackLayout row="1" class="sheet" androidOverflowEdge="all-but-bottom">
        <StackLayout class="sheet-grab" />
        <Label v-if="state.title" :text="state.title" class="sheet-title" />
        <Content />
      </StackLayout>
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
.sheet-title {
  margin-bottom: 12;
  font-family: Figtree-Bold;
  font-size: 22;
  letter-spacing: -0.02;
  color: var(--ink);
}
</style>
