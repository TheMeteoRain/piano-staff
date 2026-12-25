<script setup lang="ts">
// A lucide icon by its kebab-case name, so screen code reads the same as on
// mobile (which draws the same icons from the lucide font).
import { ICONS, type IconName } from './icons'

withDefaults(defineProps<{ name: IconName; size?: number }>(), { size: 20 })
</script>

<template>
  <component
    :is="ICONS[name]"
    :size="size"
    :stroke-width="2"
    aria-hidden="true"
    class="shrink-0"
  />
</template>
