<script setup lang="ts">
// A lucide icon, drawn from the lucide icon font (the web app draws the same
// icons as SVG).
import { GLYPHS, type IconName } from './glyphs'

withDefaults(defineProps<{ name: IconName; size?: number }>(), { size: 20 })
</script>

<template>
  <Label :text="GLYPHS[name]" class="icon" :fontSize="size" />
</template>
