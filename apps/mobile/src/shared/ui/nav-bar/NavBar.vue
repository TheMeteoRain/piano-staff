<script setup lang="ts">
// The 44pt bar of a sub-page: a back link in the accent (DESIGN.md, Phone).
import { Icon } from '../icon'

defineProps<{ back: string }>()
const emit = defineEmits<{ back: [] }>()
</script>

<template>
  <StackLayout orientation="horizontal" class="nav-bar" @tap="emit('back')">
    <Icon name="chevron-left" :size="22" class="nav-back-icon" />
    <Label :text="back" class="nav-back" />
  </StackLayout>
</template>
