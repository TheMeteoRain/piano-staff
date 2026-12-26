<script setup lang="ts">
// The piece picked in the list, along the bottom above the tab bar, as on
// the web phone: its title and composer (pressed, they show its preview),
// Play for its first ten seconds, Open and Close. A line along the top edge
// shows how far the opening has played. The slot is for more to do with it.
import { computed } from 'nativescript-vue'
import type { Piece } from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import type { Listen } from '../model/listen'

const props = defineProps<{
  piece: Piece
  listen: Listen
  /** in place of its composer; `wrong` when it says what failed */
  line?: string
  wrong?: boolean
}>()
const emit = defineEmits<{
  listen: []
  open: []
  preview: []
  close: []
}>()
const on = computed(() => props.listen.now.value === props.piece.id)
const failed = computed(() => props.listen.failed.value === props.piece.id)
const line = computed(() =>
  failed.value
    ? 'This score couldn’t be played'
    : (props.line ?? props.piece.composer),
)
</script>

<template>
  <GridLayout columns="*, auto, auto, auto, auto" class="player-bar">
    <StackLayout
      v-if="on"
      colSpan="5"
      class="player-bar-share"
      :width="`${listen.share.value * 100}%`"
    />
    <StackLayout
      class="player-bar-which"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="`Preview ${piece.title}`"
      @tap="emit('preview')"
    >
      <Label :text="piece.title" maxLines="1" class="player-bar-title" />
      <Label
        v-if="line"
        :text="line"
        maxLines="1"
        :class="['player-bar-line', { failed: failed || wrong }]"
        accessibilityLiveRegion="1"
      />
    </StackLayout>
    <GridLayout
      col="1"
      :class="['piece-tile-listen player-bar-part', { on }]"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="on ? 'Stop' : 'Play'"
      @tap="emit('listen')"
    >
      <Icon
        :name="on ? (listen.loading.value ? 'loader-circle' : 'square') : 'play'"
        :size="16"
        class="piece-tile-listen-glyph"
      />
    </GridLayout>
    <GridLayout v-if="$slots.default" col="2" class="player-bar-part">
      <slot />
    </GridLayout>
    <Button col="3" label="Open" class="player-bar-part" @press="emit('open')" />
    <Button
      col="4"
      kind="icon-plain"
      icon="x"
      label="Close player"
      class="player-bar-part"
      @press="emit('close')"
    />
  </GridLayout>
</template>

<style>
.player-bar {
  height: 68;
  border-top-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.player-bar-share {
  height: 3;
  horizontal-align: left;
  vertical-align: top;
  background-color: var(--accent);
}
.player-bar-which {
  margin-left: 16;
  vertical-align: center;
}
.player-bar-title {
  font-family: Figtree-SemiBold;
  font-size: 16;
  letter-spacing: -0.01;
  color: var(--ink);
}
.player-bar-line {
  font-size: 13;
  color: var(--ink-2);
}
.player-bar-line.failed {
  font-family: Figtree-SemiBold;
  color: var(--warn);
}
.player-bar-part {
  margin-left: 8;
  vertical-align: center;
}
</style>
