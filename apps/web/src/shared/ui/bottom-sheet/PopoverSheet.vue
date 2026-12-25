<script setup lang="ts">
// Content that opens from its trigger: a popover beside it, or a bottom
// sheet on a phone (useOnPhone). The `trigger` slot is one button. The
// sheet shows `title` as its heading unless the content brings its own
// DrawerTitle (`heading` false); the popover takes it as its name.
import {
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
} from 'reka-ui'
import { useOnPhone } from '@/shared/lib/on-phone'
import BottomSheet from './BottomSheet.vue'

withDefaults(
  defineProps<{
    title: string
    heading?: boolean
    align?: 'start' | 'center' | 'end'
  }>(),
  { heading: true, align: 'start' },
)
const open = defineModel<boolean>('open', { required: true })
const onPhone = useOnPhone()
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger as-child>
      <slot name="trigger" />
    </PopoverTrigger>
    <PopoverPortal v-if="!onPhone">
      <PopoverContent
        :align="align"
        :side-offset="8"
        :collision-padding="16"
        :aria-label="title"
        class="z-50 max-h-(--reka-popover-content-available-height) w-[340px] max-w-[calc(100vw-32px)] overflow-y-auto rounded-card border border-hair bg-card p-4 text-ink shadow-raised outline-none data-[state=open]:animate-pop-in"
      >
        <slot />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
  <BottomSheet
    v-if="onPhone"
    v-model:open="open"
    :title="heading ? title : undefined"
  >
    <slot />
  </BottomSheet>
</template>
