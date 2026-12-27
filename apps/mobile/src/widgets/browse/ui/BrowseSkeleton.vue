<script setup lang="ts">
// Stands in for the list while its scores are read (DESIGN.md, Waiting), in
// the learner's look; a quick read never shows it.
import { onUnmounted, ref } from 'nativescript-vue'
import { usePreference } from '@/shared/lib/preferences'
import { PAGES_ACROSS } from '../model/looks'

const look = usePreference('browseLook')
const shown = ref(false)
const timer = setTimeout(() => (shown.value = true), 300)
onUnmounted(() => clearTimeout(timer))
const ROWS = { names: 12, lines: 6, pages: 3 }
</script>

<template>
  <StackLayout
    accessible="true"
    accessibilityLabel="Loading scores"
    accessibilityLiveRegion="1"
    class="skeleton"
  >
    <template v-if="shown">
      <GridLayout
        v-for="n in ROWS[look]"
        :key="n"
        :columns="look === 'pages' ? Array(PAGES_ACROSS).fill('*').join(', ') : '44, *'"
        rows="auto, auto"
        :class="look === 'pages' ? 'skeleton-pages' : 'skeleton-row'"
      >
        <template v-if="look === 'pages'">
          <StackLayout
            v-for="p in PAGES_ACROSS"
            :key="p"
            :col="p - 1"
            class="skeleton-bar skeleton-page"
          />
        </template>
        <template v-else>
          <StackLayout class="skeleton-bar skeleton-play" />
          <StackLayout col="1" class="skeleton-text">
            <StackLayout class="skeleton-bar skeleton-title" />
            <StackLayout class="skeleton-bar skeleton-by" />
          </StackLayout>
          <StackLayout
            v-if="look === 'lines'"
            row="1"
            colSpan="2"
            class="skeleton-bar skeleton-line"
          />
        </template>
      </GridLayout>
    </template>
  </StackLayout>
</template>

<style>
.skeleton {
  animation-name: skeleton-pulse;
  animation-duration: 1s;
  animation-iteration-count: infinite;
  animation-direction: alternate;
}
@keyframes skeleton-pulse {
  from {
    opacity: 1;
  }
  to {
    opacity: 0.5;
  }
}
.skeleton-bar {
  border-radius: 4;
  background-color: var(--track);
}
.skeleton-row {
  padding: 10 14;
  border-bottom-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.skeleton-pages {
  padding: 0 16;
}
.skeleton-page {
  height: 216;
  margin: 8 8 36 8;
}
.skeleton-play {
  width: 44;
  height: 44;
  border-radius: 8;
}
.skeleton-text {
  margin-left: 12;
  vertical-align: center;
}
.skeleton-title {
  width: 60%;
  height: 14;
  horizontal-align: left;
}
.skeleton-by {
  width: 40%;
  height: 12;
  margin-top: 8;
  horizontal-align: left;
}
.skeleton-line {
  height: 48;
  margin-top: 12;
}
</style>
