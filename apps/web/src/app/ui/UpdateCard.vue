<script setup lang="ts">
// "A new version is ready" with Later and Update: above the tab bar on a
// phone, in the bottom corner wider. Filled with the accent, as the messages
// (shared/ui/notice) are, so it isn't taken for one of the page's cards. It
// stays until one is pressed; Later puts it off until the app opens again,
// and the sidebar and Settings offer the update meanwhile. It keeps away
// from pages where someone is in the middle of something.
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAppUpdate } from '@/shared/lib/app-updates'

const BUSY = new Set<unknown>([
  'practice-piece',
  'practice-shared',
  'edit-piece',
  'game',
  'flash-cards',
])
const { state, restart } = useAppUpdate()
const route = useRoute()
const later = ref(false)
const ready = computed(() =>
  state.value?.kind === 'ready' && !later.value && !BUSY.has(route.name)
    ? state.value
    : undefined,
)
</script>

<template>
  <div
    aria-live="polite"
    class="pointer-events-none fixed inset-x-3 bottom-[calc(var(--tab-bar)+var(--player-bar,0px)+env(safe-area-inset-bottom)+12px)] z-30 @rail/shell:left-auto @rail/shell:right-5"
  >
    <Transition
      enter-from-class="translate-y-4 opacity-0"
      leave-to-class="opacity-0"
      enter-active-class="transition-[opacity,translate] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]"
      leave-active-class="transition-opacity duration-150 ease-in"
    >
      <div
        v-if="ready"
        data-testid="update-card"
        class="pointer-events-auto flex items-center gap-1 rounded-card bg-accent py-2.5 ps-4 pe-2.5 text-on-accent shadow-raised @rail/shell:w-[400px]"
      >
        <div class="min-w-0 flex-1">
          <p class="text-body font-semibold">A new version is ready</p>
          <p v-if="ready.version" class="text-meta">
            Musical Sight {{ ready.version }}
          </p>
        </div>
        <button
          type="button"
          class="h-11 shrink-0 rounded-control px-3 text-control font-semibold hover:bg-on-accent/15 focus-visible:outline-on-accent pointer-fine:h-9"
          @click="later = true"
        >
          Later
        </button>
        <button
          type="button"
          class="h-11 shrink-0 rounded-control bg-on-accent px-4 text-control font-semibold text-accent hover:bg-on-accent/90 focus-visible:outline-on-accent pointer-fine:h-9"
          @click="restart"
        >
          Update
        </button>
      </div>
    </Transition>
  </div>
</template>
