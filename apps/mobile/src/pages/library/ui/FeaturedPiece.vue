<script setup lang="ts">
// The featured piece above the library, as on the web phone: its 88×58
// thumbnail, title, a status line led by `label` in accent ("Just imported
// · not started · Erik Satie", "Continue · measure 16 of 78 · today") and
// the way into practice (`action`, full width under the text; Continue's
// with the play icon). The piece menu (`menu`) sits at the card's top
// right. While the learner chooses pieces (`selected` set) a checkbox sits
// on the thumbnail, the thumbnail and text toggle it, and chosen, it takes
// the chosen wash.
import type { Piece } from '@piano-staff/core'
import { PieceThumbnail } from '@/entities/piece'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'

withDefaults(
  defineProps<{
    piece: Piece
    label: string
    detail: string
    action: string
    play?: boolean
    selected?: boolean
  }>(),
  { selected: undefined },
)
const emit = defineEmits<{ start: []; toggle: [] }>()
</script>

<template>
  <GridLayout
    :class="['featured', { 'featured-chosen': selected }]"
    :accessibilityLabel="label"
  >
    <StackLayout>
      <GridLayout
        columns="88, *"
        :accessible="selected !== undefined"
        :accessibilityRole="selected !== undefined ? 'checkbox' : undefined"
        :accessibilityState="
          selected === undefined ? undefined : selected ? 'checked' : 'unchecked'
        "
        :accessibilityLabel="selected !== undefined ? piece.title : undefined"
        @tap="selected !== undefined && emit('toggle')"
      >
        <GridLayout col="0" verticalAlignment="center">
          <PieceThumbnail :piece="piece" :height="58" />
          <Checkbox
            v-if="selected !== undefined"
            :checked="selected"
            class="featured-box"
          />
        </GridLayout>
        <StackLayout col="1" class="featured-text">
          <Label :text="piece.title" textWrap="true" class="featured-title" />
          <Label textWrap="true" class="featured-meta">
            <FormattedString>
              <Span :text="label" class="featured-label" />
              <Span :text="` · ${detail}`" />
            </FormattedString>
          </Label>
        </StackLayout>
      </GridLayout>
      <Button
        :label="action"
        :icon="play ? 'play' : undefined"
        class="featured-action"
        @press="emit('start')"
      />
    </StackLayout>
    <!-- the piece menu at the card's top right -->
    <GridLayout
      v-if="selected === undefined && $slots.menu"
      class="featured-menu"
    >
      <slot name="menu" />
    </GridLayout>
  </GridLayout>
</template>

<style>
.featured {
  padding: 16;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.featured-chosen {
  border-width: 1.5;
  border-color: var(--accent);
  background-color: var(--accent-soft);
}
.featured-box {
  margin: 4;
  horizontal-align: left;
  vertical-align: top;
}
.featured-text {
  margin: 0 36 0 16;
  vertical-align: center;
}
.featured-title {
  font-family: Figtree-SemiBold;
  font-size: 16;
  letter-spacing: -0.01;
  color: var(--ink);
}
.featured-meta {
  margin-top: 4;
  font-size: 13;
  color: var(--ink-2);
}
.featured-label {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
.featured-action {
  margin-top: 16;
}
.featured-menu {
  margin: -10 -10 0 0;
  horizontal-align: right;
  vertical-align: top;
}
</style>
