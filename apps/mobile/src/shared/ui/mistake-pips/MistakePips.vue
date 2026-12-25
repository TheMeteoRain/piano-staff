<script setup lang="ts">
// Mistake pips in the game bar: one per allowed mistake, ember filled once used.
defineProps<{ used: number; total: number }>()
</script>

<template>
  <StackLayout
    orientation="horizontal"
    class="pips"
    accessible="true"
    :accessibilityLabel="`${used} of ${total} mistakes used`"
  >
    <StackLayout
      v-for="i in total"
      :key="i"
      :class="['pip', { 'pip-used': i <= used }]"
    />
  </StackLayout>
</template>

<style>
.pips {
  horizontal-align: left;
  vertical-align: center;
}
.pip {
  width: 10;
  height: 10;
  margin-right: 6;
  border-radius: 5;
  border-width: 1.5;
  border-color: var(--hair-strong);
}
.pip-used {
  border-color: var(--warn);
  background-color: var(--warn);
}
</style>
