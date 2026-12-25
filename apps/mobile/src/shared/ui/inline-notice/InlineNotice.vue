<script setup lang="ts">
// An inline notice (DESIGN.md, Screen-state patterns): something changed
// mid-task. A card with an icon tile, a title, one line of what still works
// and, on phone, a quiet ghost action under the text; when `dismissible`, a
// plain 44pt close button at the end. A helper guide's heads-up (`headsUp`)
// has its icon tile in the accent wash. It never blocks.
import { Button } from '../button'
import { Icon, type IconName } from '../icon'

defineProps<{
  title: string
  body: string
  icon: IconName
  action?: string
  dismissible?: boolean
  headsUp?: boolean
}>()
const emit = defineEmits<{ action: []; dismiss: [] }>()
</script>

<template>
  <GridLayout columns="auto, *, auto" class="notice">
    <GridLayout
      col="0"
      :class="['notice-tile', { 'notice-tile-heads-up': headsUp }]"
    >
      <Icon :name="icon" :size="16" class="notice-glyph" />
    </GridLayout>
    <StackLayout col="1" class="notice-text">
      <Label :text="title" textWrap="true" class="notice-title" />
      <Label :text="body" textWrap="true" class="notice-body" />
      <Button
        v-if="action"
        kind="ghost"
        size="touch"
        :label="action"
        class="notice-action"
        @press="emit('action')"
      />
    </StackLayout>
    <Button
      v-if="dismissible"
      col="2"
      kind="icon-plain"
      size="touch"
      icon="x"
      label="Dismiss"
      class="notice-dismiss"
      @press="emit('dismiss')"
    />
  </GridLayout>
</template>

<style>
.notice {
  padding: 14;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.notice-tile {
  width: 32;
  height: 32;
  border-radius: 8;
  background-color: var(--thumb);
  vertical-align: top;
}
.notice-tile-heads-up {
  background-color: var(--accent-soft);
}
.notice-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink-2);
}
.notice-tile-heads-up .notice-glyph {
  color: var(--accent);
}
.notice-text {
  margin-left: 12;
}
.notice-title {
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--ink);
}
.notice-body {
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
.notice-action {
  margin-top: 12;
  horizontal-align: left;
}
.notice-dismiss {
  margin: -8 -8 0 0;
  vertical-align: top;
  color: var(--ink-2);
}
</style>
