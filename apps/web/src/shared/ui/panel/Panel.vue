<script setup lang="ts">
// A panel: card fill, hairline, Rest shadow, 12px corners. Padding 10px for
// media cards, 16px for text panels, 20px for side panels.
withDefaults(defineProps<{ padding?: 'media' | 'text' | 'side' }>(), {
  padding: 'text',
})

const PADDING = { media: 'p-2.5', text: 'p-4', side: 'p-5' }
</script>

<template>
  <div
    :class="[
      'rounded-card border border-hair bg-card shadow-rest',
      PADDING[padding],
    ]"
  >
    <slot />
  </div>
</template>
