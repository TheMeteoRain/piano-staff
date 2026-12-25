<script setup lang="ts">
// An inline notice for something that changed mid-task (MIDI disconnected):
// icon tile, title, one line of what still works, one quiet action and,
// when `dismissible`, a plain 44px close button at the end. When the notice
// is narrow (phone) the action moves under the text. A helper guide's
// heads-up (`headsUp`) has its icon tile in the accent wash.
import { Button } from '@/shared/ui/button'
import { Icon, type IconName } from '@/shared/ui/icon'

defineProps<{
  title: string
  body: string
  icon: IconName
  action?: string
  /** the action is under way */
  loading?: boolean
  dismissible?: boolean
  headsUp?: boolean
}>()
const emit = defineEmits<{ action: []; dismiss: [] }>()
</script>

<template>
  <div
    class="@container rounded-card border border-hair bg-card shadow-raised"
    role="status"
  >
    <div class="flex items-start">
      <div
        class="flex min-w-0 flex-1 flex-col gap-3 p-3 @md:flex-row @md:items-center"
      >
        <div class="flex min-w-0 flex-1 items-start gap-3">
          <span
            :class="[
              'grid size-8 shrink-0 place-items-center rounded-control',
              headsUp ? 'bg-accent-soft text-accent' : 'bg-thumb text-ink-2',
            ]"
          >
            <Icon :name="icon" :size="18" />
          </span>
          <div class="min-w-0">
            <p class="text-control font-semibold text-ink">{{ title }}</p>
            <p class="text-meta text-ink-2">{{ body }}</p>
          </div>
        </div>
        <Button
          v-if="action"
          kind="ghost"
          size="sm"
          :label="action"
          :loading="loading"
          class="self-start @md:self-auto"
          @press="emit('action')"
        />
      </div>
      <Button
        v-if="dismissible"
        kind="icon-plain"
        size="touch"
        icon="x"
        label="Dismiss"
        class="m-1.5 shrink-0 text-ink-2 @md:self-center"
        @press="emit('dismiss')"
      />
    </div>
  </div>
</template>
