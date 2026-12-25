<script setup lang="ts">
// A ring filled clockwise from 12 o'clock to `value` (0–1), built from core
// views: each half of the fill is a ring clipped to one half, turned inside
// a container clipped to the other half. Colours come from the parent's CSS
// on `.arc-track` and `.arc-fill`; content in the slot sits in the centre.
import { computed } from 'nativescript-vue'

const props = defineProps<{ size: number; stroke: number; value: number }>()
const deg = computed(() => Math.min(1, Math.max(0, props.value)) * 360)
const half = computed(() => props.size / 2)
</script>

<template>
  <GridLayout :width="size" :height="size" class="arc">
    <StackLayout class="arc-track" :borderRadius="half" :borderWidth="stroke" />
    <AbsoluteLayout
      v-if="deg > 0"
      :width="half"
      :height="size"
      horizontalAlignment="right"
    >
      <AbsoluteLayout
        :left="-half"
        :width="size"
        :height="size"
        :rotate="Math.min(deg, 180) - 180"
      >
        <AbsoluteLayout :left="half" :width="half" :height="size">
          <StackLayout
            :left="-half"
            :width="size"
            :height="size"
            class="arc-fill"
            :borderRadius="half"
            :borderWidth="stroke"
          />
        </AbsoluteLayout>
      </AbsoluteLayout>
    </AbsoluteLayout>
    <AbsoluteLayout
      v-if="deg > 180"
      :width="half"
      :height="size"
      horizontalAlignment="left"
    >
      <AbsoluteLayout :width="size" :height="size" :rotate="deg - 180">
        <AbsoluteLayout :left="half" :width="half" :height="size">
          <StackLayout
            :left="-half"
            :width="size"
            :height="size"
            class="arc-fill"
            :borderRadius="half"
            :borderWidth="stroke"
          />
        </AbsoluteLayout>
      </AbsoluteLayout>
    </AbsoluteLayout>
    <slot />
  </GridLayout>
</template>

<style>
.arc-track {
  border-color: var(--track);
}
.arc-fill {
  border-color: var(--accent);
}
</style>
