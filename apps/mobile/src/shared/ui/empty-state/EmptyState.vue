<script setup lang="ts">
// An empty result (DESIGN.md, Screen-state patterns): a centred block with a
// 56pt card tile and icon, a heading that names the query or filter, one or
// two lines on why, and one ghost way out.
import { Button } from '../button'
import { Icon, type IconName } from '../icon'

defineProps<{ title: string; body: string; icon: IconName; action?: string }>()
const emit = defineEmits<{ action: [] }>()
</script>

<template>
  <StackLayout class="empty">
    <GridLayout class="empty-tile">
      <Icon :name="icon" :size="24" class="empty-glyph" />
    </GridLayout>
    <Label :text="title" textWrap="true" class="empty-title" />
    <Label :text="body" textWrap="true" class="empty-body" />
    <Button
      v-if="action"
      kind="ghost"
      size="touch"
      :label="action"
      class="empty-action"
      @press="emit('action')"
    />
  </StackLayout>
</template>

<style>
.empty {
  padding: 24 16;
  horizontal-align: center;
}
.empty-tile {
  width: 56;
  height: 56;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
  horizontal-align: center;
}
.empty-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink-2);
}
.empty-title {
  margin-top: 16;
  text-align: center;
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
}
.empty-body {
  margin-top: 6;
  text-align: center;
  font-size: 15;
  line-height: 4;
  color: var(--ink-2);
}
.empty-action {
  margin-top: 16;
  horizontal-align: center;
}
</style>
