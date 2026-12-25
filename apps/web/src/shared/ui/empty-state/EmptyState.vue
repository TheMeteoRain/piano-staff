<script setup lang="ts">
// An empty result (a search or filter with nothing): a centred block with a
// 56px icon tile, a heading that names the query, why (the `body` prop or
// slot), and one way out (44px on touch).
import { Button } from '@/shared/ui/button'
import { Icon, type IconName } from '@/shared/ui/icon'

defineProps<{ title: string; body?: string; icon: IconName; action?: string }>()
const emit = defineEmits<{ action: [] }>()
</script>

<template>
  <div
    class="mx-auto flex max-w-[400px] flex-col items-center px-4 py-10 text-center"
  >
    <span
      class="grid size-14 place-items-center rounded-card border border-hair bg-card text-ink-2 shadow-rest"
    >
      <Icon :name="icon" :size="24" />
    </span>
    <h2 class="mt-4 text-section wrap-break-word text-ink">{{ title }}</h2>
    <p class="mt-1.5 text-body text-pretty text-ink-2">
      <slot name="body">{{ body }}</slot>
    </p>
    <Button
      v-if="action"
      kind="ghost"
      :label="action"
      class="mt-5 pointer-coarse:h-11"
      @press="emit('action')"
    />
  </div>
</template>
