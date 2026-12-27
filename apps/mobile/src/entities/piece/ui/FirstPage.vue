<script setup lang="ts">
// A score's first page as a small sheet of paper: its title and composer,
// then the page as printed, cut off at the frame. White in dark mode too,
// unless Settings has the music match the theme.
import type { Piece } from '@piano-staff/core'
import { usePicture } from '../model/picture'
import MarkedLabel from './MarkedLabel.vue'

const props = defineProps<{ piece: Piece; width: number; height: number; words?: string[] }>()
const { src, paperClass } = usePicture(() => props.piece, 'page')
</script>

<template>
  <GridLayout
    rows="auto, auto, *"
    :width="width"
    :height="height"
    :class="['first-page', paperClass]"
    accessibilityHidden="true"
  >
    <MarkedLabel :text="piece.title" :words="words" textWrap="true" maxLines="2" class="first-page-title" />
    <MarkedLabel row="1" :text="piece.composer" :words="words" maxLines="1" class="first-page-composer" />
    <!-- lets the page run past the frame and be cut off -->
    <AbsoluteLayout row="2" clipToBounds="true">
      <Image v-if="src" :src="src" :width="width - 18" stretch="aspectFit" loadMode="async" left="8" top="4" />
    </AbsoluteLayout>
  </GridLayout>
</template>

<style>
.first-page {
  border-radius: 4;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.first-page-title {
  margin: 10 8 0 8;
  text-align: center;
  font-family: Figtree-Bold;
  font-size: 13;
  color: var(--ink);
}
.first-page-composer {
  margin: 2 8 2 8;
  text-align: center;
  font-size: 11;
  color: var(--ink-2);
}
</style>
