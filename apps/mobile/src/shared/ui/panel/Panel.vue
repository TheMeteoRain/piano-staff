<script setup lang="ts">
// A panel (DESIGN.md, Cards / Containers): card fill, hairline, Rest shadow,
// 12pt corners. Padding: media 10, text 16, side 20.
withDefaults(defineProps<{ padding?: 'media' | 'text' | 'side' }>(), {
  padding: 'text',
})
</script>

<template>
  <StackLayout :class="['panel', `panel-${padding}`]">
    <slot />
  </StackLayout>
</template>

<style>
.panel {
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.panel-media {
  padding: 10;
}
.panel-text {
  padding: 16;
}
.panel-side {
  padding: 20;
}
</style>
