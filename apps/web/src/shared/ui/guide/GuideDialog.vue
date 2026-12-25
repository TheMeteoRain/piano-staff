<script setup lang="ts">
// A helper guide (DESIGN.md, Helper guides › Guide): a 520px dialog in the
// dialog look that steers a choice the learner is about to make the long way
// round. An accent-wash icon tile, the title naming the better path, one or
// two sentences of why (the default slot), then the better path as the
// primary action and the learner's own choice as a ghost action under it.
// Escape and a scrim click mean the learner's own choice.
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { Button } from '@/shared/ui/button'
import { Icon, type IconName } from '@/shared/ui/icon'

defineProps<{
  title: string
  icon: IconName
  /** the better path */
  primary: string
  primaryIcon?: IconName
  /** the learner's own choice ("…anyway") */
  own: string
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ primary: []; own: [] }>()

function choose(action: 'primary' | 'own') {
  open.value = false
  if (action === 'primary') emit('primary')
  else emit('own')
}
</script>

<template>
  <DialogRoot :open="open" @update:open="(v) => !v && open && choose('own')">
    <DialogPortal>
      <DialogOverlay
        class="fixed inset-0 z-50 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
      />
      <DialogContent
        class="fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[520px] flex-col gap-3.5 overflow-y-auto rounded-card border border-hair bg-card px-7 py-[26px] text-ink shadow-raised outline-none data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in"
      >
        <span
          class="grid size-11 place-items-center rounded-control bg-accent-soft text-accent"
        >
          <Icon :name="icon" :size="22" />
        </span>
        <DialogTitle
          class="text-[20px] leading-[1.25] font-bold tracking-[-0.015em]"
        >
          {{ title }}
        </DialogTitle>
        <DialogDescription class="text-body leading-normal text-ink-2">
          <slot />
        </DialogDescription>
        <div class="mt-2 flex flex-col gap-2.5">
          <Button
            size="touch"
            :icon="primaryIcon"
            :label="primary"
            class="w-full"
            @press="choose('primary')"
          />
          <Button
            kind="ghost"
            size="touch"
            :label="own"
            class="w-full"
            @press="choose('own')"
          />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
