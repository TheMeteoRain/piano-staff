<script setup lang="ts">
// The shell around the score editor in the phone app (app/phone.ts): the
// size container its layout follows (App.vue), and nothing else.
import { RouterView } from 'vue-router'
</script>

<template>
  <div class="relative isolate overflow-hidden @container/shell">
    <div
      id="shell"
      class="relative isolate flex h-dvh flex-col overflow-hidden @container/shell"
    >
      <main class="relative z-[1] min-w-0 flex-1 overflow-y-auto px-4 pt-2 pb-4">
        <RouterView />
      </main>
    </div>
  </div>
</template>
