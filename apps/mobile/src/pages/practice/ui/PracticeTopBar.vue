<script setup lang="ts">
// The phone's floating top bar (Penpot "Phone / Practice · controls"):
// back, the title with "Bar n of N" centred, the icon-only Sheet | Falling
// notes toggle and More (zoom and Page/Continuous).
import { Button } from '@/shared/ui/button'
import { SegmentedControl } from '@/shared/ui/segmented'

export type PracticeView = 'sheet' | 'falling'

defineProps<{
  title: string
  bar: string
  lastBar: string
  view: PracticeView
}>()
const emit = defineEmits<{
  back: []
  more: []
  'update:view': [view: PracticeView]
}>()

const VIEWS = [
  { value: 'sheet', label: 'Sheet', icon: 'music' as const },
  {
    value: 'falling',
    label: 'Falling notes',
    icon: 'align-end-horizontal' as const,
  },
]
</script>

<template>
  <GridLayout columns="auto, *, auto, auto" class="topbar">
    <Button
      col="0"
      kind="icon-plain"
      size="touch"
      icon="chevron-left"
      label="Back to Library"
      @press="emit('back')"
    />
    <StackLayout col="1" class="topbar-title">
      <Label class="topbar-bar">
        <FormattedString>
          <Span text="Measure " />
          <Span :text="bar" class="topbar-bar-n" />
          <Span :text="` of ${lastBar}`" />
        </FormattedString>
      </Label>
      <Label :text="title" class="topbar-name" />
    </StackLayout>
    <SegmentedControl
      col="2"
      :model-value="view"
      :items="VIEWS"
      icons-only
      @update:model-value="emit('update:view', $event as PracticeView)"
    />
    <Button
      col="3"
      kind="icon-plain"
      size="touch"
      icon="ellipsis"
      label="More"
      @press="emit('more')"
    />
  </GridLayout>
</template>

<style>
.topbar {
  height: 56;
  padding: 0 6;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.topbar-title {
  vertical-align: center;
}
.topbar-bar {
  font-size: 13;
  color: var(--ink-2);
  text-align: center;
}
.topbar-bar-n {
  font-family: Figtree-Bold;
  color: var(--ink);
}
.topbar-name {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
  text-align: center;
}
</style>
