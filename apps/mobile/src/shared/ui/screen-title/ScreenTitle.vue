<script setup lang="ts">
defineProps<{ text: string }>()
</script>

<template>
  <Label :text="text" class="display" />
</template>
