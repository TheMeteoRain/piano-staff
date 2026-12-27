<script setup lang="ts">
// Settings › About › Update log: what changed in each version, newest first,
// a card per version. In the Settings column from the rail width (back to
// About); a page of its own on phone (back to Settings).
import { RouterLink } from 'vue-router'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import { UPDATE_LOG } from '@piano-staff/core/about'
</script>

<template>
  <section aria-labelledby="updates-title">
    <RouterLink
      to="/settings#about"
      class="relative -ml-2 flex h-11 w-fit items-center gap-0.5 rounded-control pr-2 text-[17px] text-accent @rail/shell:-ml-1 @rail/shell:h-6 @rail/shell:text-body @rail/shell:pointer-coarse:after:absolute @rail/shell:pointer-coarse:after:inset-x-0 @rail/shell:pointer-coarse:after:-inset-y-2.5"
    >
      <Icon name="chevron-left" :size="22" class="@rail/shell:hidden" />
      <Icon name="chevron-left" :size="16" class="hidden @rail/shell:block" />
      <span class="@rail/shell:hidden">Settings</span>
      <span class="hidden @rail/shell:inline">About</span>
    </RouterLink>
    <h1
      id="updates-title"
      class="text-display @rail/shell:mt-[3px] @rail/shell:text-headline"
    >
      Update log
    </h1>

    <Panel
      v-for="entry in UPDATE_LOG"
      :key="entry.version"
      class="mt-[18px] p-4 @rail/shell:mt-4 @rail/shell:p-[18px]"
    >
      <h2 class="text-section text-ink">Version {{ entry.version }}</h2>
      <ul
        class="mt-2 max-w-[65ch] list-disc space-y-1.5 pl-5 text-body leading-[1.6] text-ink-2"
      >
        <li v-for="change in entry.changes" :key="change">{{ change }}</li>
      </ul>
    </Panel>
  </section>
</template>
