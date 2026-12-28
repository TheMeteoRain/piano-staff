<script setup lang="ts">
// The Install button: the browser's own install dialog, or on iPad and iPhone,
// where a page can't ask for it, the steps to do it by hand. Once
// installed, a check says so, with a link that opens the app from a browser tab.
import { ref } from 'vue'
import {
  install,
  installed,
  installPrompt,
  openable,
} from '@/shared/lib/install-prompt'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Icon } from '@/shared/ui/icon'

const steps = ref(false)
</script>

<template>
  <div v-if="installed" class="flex items-center gap-4">
    <span
      class="flex items-center gap-1.5 text-control font-semibold text-ok"
    >
      <Icon name="check" :size="16" />Installed
    </span>
    <!-- noopener: the browser gives only such a link to the app -->
    <a
      v-if="openable"
      href="/"
      target="_blank"
      rel="noopener"
      aria-label="Open the app"
      class="relative rounded-control text-control font-semibold text-accent pointer-coarse:after:absolute pointer-coarse:after:-inset-3 pointer-fine:hover:underline"
      >Open</a
    >
  </div>
  <Button
    v-else
    kind="ghost"
    label="Install"
    class="pointer-coarse:h-11"
    @press="installPrompt ? install() : (steps = true)"
  />
  <Dialog v-model:open="steps" title="Install Musical Sight" :width="460">
    <ol class="list-decimal space-y-2.5 pl-5 text-body text-ink marker:font-semibold marker:text-ink-2">
      <li>Open the browser’s <b class="font-semibold">Share</b> menu. In some versions it is under <b class="font-semibold">⋯</b>.</li>
      <li>Choose <b class="font-semibold">Add to Home Screen</b>.</li>
      <li>Tap <b class="font-semibold">Add</b>, then open Musical Sight from the Home Screen.</li>
    </ol>
    <p class="mt-4 text-meta text-ink-2">
      The installed app starts with an empty Library. To bring your scores along, sign in to the same account in both, or save a backup here and restore it there.
    </p>
    <template #footer>
      <Button kind="primary" label="Done" class="pointer-coarse:h-11" @press="steps = false" />
    </template>
  </Dialog>
</template>
