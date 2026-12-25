<script setup lang="ts">
// The modal page a Dialog opens: a 44pt bar with the title and a close
// button over the dialog's content, scrolling when it is long.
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
const Content = () => props.state.content()
</script>

<template>
  <Page actionBarHidden="true" @shownModally="fillModalPage">
    <GridLayout rows="auto, *" class="dialog-page">
      <GridLayout columns="44, *, 44" class="dialog-bar">
        <Label col="1" :text="state.title" class="dialog-title" />
        <Button
          col="2"
          kind="icon-plain"
          size="touch"
          icon="x"
          label="Close"
          @press="closeModal"
        />
      </GridLayout>
      <ScrollView row="1">
        <StackLayout class="dialog-body">
          <Content />
        </StackLayout>
      </ScrollView>
    </GridLayout>
  </Page>
</template>

<style>
.dialog-page {
  background-color: var(--card);
}
.dialog-bar {
  height: 44;
  padding: 0 4;
  border-bottom-width: 1;
  border-color: var(--hair);
}
.dialog-title {
  horizontal-align: center;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 17;
  letter-spacing: -0.01;
  color: var(--ink);
}
.dialog-body {
  padding: 16;
}
</style>
