<script setup lang="ts">
// The app shell, at most 2160px wide and centred in wider windows, over a
// light field as wide as the window. Its width (a CSS container, not the screen) picks the
// navigation: the tab bar on a phone, or a top bar with the sidebar in a
// drawer in other narrow windows, below "rail"; the icon rail from "rail", the full
// sidebar from "sidebar" (see --container-* in style.css). Full-screen
// routes (drills and their results) leave the navigation out. A reading
// of photos kept on the device carries on from app start, on any page. A
// drill or a flash card deck is a new page for each topic. The New
// collection dialog opens from the Collections screen and from any Add to
// collection. With the tab bar, the scrolling main stops 4px short of the
// bottom edge, under the bar, so at fractional device pixel ratios no
// rounded sliver of scrolled content shows below the frosted bar; what floats
// at the bottom clears the bar's height by --tab-bar. A page's player bar
// (widgets/browse) goes in #shell-bar, along the whole bottom under the side
// menu, or above the tab bar; it clears that by --player-bar (style.css).
import { computed, watchEffect } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { NewCollection } from '@/features/collections'
import { KeptRemovedToast, usePickUpReading } from '@/features/import-score'
import { useOnPhone } from '@/shared/lib/on-phone'
import { usePreference } from '@/shared/lib/preferences'
import { RAIL_WIDTH, useShellWidth } from '@/shared/lib/shell'
import { AppSidebar, AppTabBar, AppTopBar } from '@/widgets/app-nav'
import LightField from './ui/LightField.vue'
import StepNotice from './ui/StepNotice.vue'
import UpdateCard from './ui/UpdateCard.vue'

usePickUpReading()
const route = useRoute()
const fullscreen = computed(() => route.meta.fullscreen === true)
const onPhone = useOnPhone()
const shellWidth = useShellWidth()
const tabBar = computed(() => !fullscreen.value && onPhone.value)
const topBar = computed(
  () => !fullscreen.value && !onPhone.value && shellWidth.value < RAIL_WIDTH,
)

// Settings › Appearance: data-theme pins light or dark (the tokens follow
// it); data-paper="match" lets notation take the theme (style.css)
const theme = usePreference('theme')
const whitePaper = usePreference('whitePaper')
watchEffect(() => {
  const root = document.documentElement
  if (theme.value === 'system') delete root.dataset.theme
  else root.dataset.theme = theme.value
  if (whitePaper.value) delete root.dataset.paper
  else root.dataset.paper = 'match'
})
</script>

<template>
  <div class="relative isolate overflow-hidden @container/shell">
  <LightField />
  <div
    id="shell"
    class="relative isolate mx-auto flex h-dvh max-w-[2160px] flex-col overflow-hidden @container/shell min-[2161px]:shadow-[0_0_0_1px_var(--hair)]"
    :style="{
      '--tab-bar': tabBar ? '49px' : '0px',
      '--player-height': tabBar ? '62px' : '76px',
    }"
  >
    <div class="flex min-h-0 flex-1" :class="topBar && 'flex-col'">
    <AppSidebar v-if="!fullscreen" />
    <AppTopBar v-if="topBar" />
    <main
      :class="[
        'relative z-[1] min-w-0 flex-1 overflow-y-auto',
        fullscreen
          ? 'px-4 pt-[max(8px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] @rail/shell:px-8 @rail/shell:pt-3.5 @rail/shell:pb-7'
          : 'px-4 pb-(--under-main) @rail/shell:px-8 @rail/shell:pt-10 @sidebar/shell:pt-[30px] low:pt-3!',
        tabBar && 'mb-1',
        !fullscreen &&
          (topBar ? 'pt-4' : 'pt-[max(16px,env(safe-area-inset-top))]'),
      ]"
    >
      <!-- a drill or deck switched to another topic starts afresh -->
      <RouterView v-slot="{ Component, route: shown }">
        <component
          :is="Component"
          :key="
            shown.name === 'game' || shown.name === 'flash-cards'
              ? shown.path
              : undefined
          "
        />
      </RouterView>
    </main>
    </div>
    <div
      id="shell-bar"
      class="relative z-10 shrink-0"
      :class="tabBar && '*:mb-[calc(var(--tab-bar)+env(safe-area-inset-bottom))]'"
    />
    <AppTabBar v-if="tabBar" />
    <NewCollection />
    <!-- one at a time, but for a moment -->
    <div
      class="pointer-events-none fixed inset-x-4 top-[max(16px,env(safe-area-inset-top))] z-30"
    >
      <KeptRemovedToast />
      <StepNotice />
    </div>
    <UpdateCard />
  </div>
  </div>
</template>
