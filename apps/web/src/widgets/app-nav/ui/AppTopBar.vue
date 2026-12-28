<script setup lang="ts">
// The top bar in a narrow window that isn't a phone: a menu button and the
// app mark with its name, which lead to the Library. The button opens the full sidebar as a drawer from the left,
// over the scrim. Escape, the scrim or following one of its links closes it,
// and focus goes back to the button. A dot on the button says photos are
// being transcribed, as the Library's icon does in the sidebar, or that an
// update is ready.
import { computed, ref } from 'vue'
import {
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from 'reka-ui'
import { RouterLink } from 'vue-router'
import { usePhotoJob } from '@/features/import-score'
import { useAppUpdate } from '@/shared/lib/app-updates'
import { BrandMark } from '@/shared/ui/brand-mark'
import { Icon } from '@/shared/ui/icon'
import AppSidebar from './AppSidebar.vue'

const open = ref(false)
const job = usePhotoJob()
const { state: update } = useAppUpdate()
const news = computed(() =>
  [
    job.value && 'transcribing photos',
    update.value?.kind === 'ready' && 'update ready',
  ].filter(Boolean),
)
function onClick(e: MouseEvent) {
  if ((e.target as Element).closest('a')) open.value = false
}
</script>

<template>
  <header
    class="relative z-10 flex h-[calc(52px+env(safe-area-inset-top))] shrink-0 items-center gap-1.5 border-b border-hair bg-side px-2 pt-[env(safe-area-inset-top)]"
  >
    <DialogRoot v-model:open="open">
      <DialogTrigger
        :aria-label="['Menu', ...news].join(', ')"
        class="relative grid size-10 place-items-center rounded-control text-ink transition-colors duration-150 pointer-coarse:size-11 pointer-fine:hover:bg-accent-soft active:bg-accent-soft"
      >
        <Icon name="menu" :size="20" />
        <span
          v-if="news.length"
          class="absolute top-1.5 right-2 size-2.5 rounded-full bg-accent ring-2 ring-card"
        />
      </DialogTrigger>
      <DialogPortal>
        <DialogOverlay
          class="fixed inset-0 z-50 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
        />
        <DialogContent
          :aria-describedby="undefined"
          class="fixed inset-y-0 left-0 z-50 text-ink shadow-raised outline-none data-[state=closed]:animate-side-out data-[state=open]:animate-side-in"
          @click="onClick"
        >
          <DialogTitle class="sr-only">Menu</DialogTitle>
          <AppSidebar drawer />
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
    <RouterLink
      to="/"
      aria-label="Musical Sight"
      class="flex h-10 items-center gap-2.5 rounded-control pr-2 pointer-coarse:h-11"
    >
      <BrandMark class="size-[26px]! rounded-sm! [&>svg]:h-4" />
      <span class="text-body font-bold tracking-[-0.01em] text-ink"
        >Musical Sight</span
      >
    </RouterLink>
  </header>
</template>
