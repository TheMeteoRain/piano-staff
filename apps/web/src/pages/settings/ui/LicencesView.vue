<script setup lang="ts">
// Settings › About › Open-source licences: every open-source part the app
// is built with, as the build lists it, one row each sorted by name: the
// name, its version (under the name on phone) and the licence its package
// declares. The licence texts ship with the app (licences.json) but the
// page doesn't show them. A desktop AppImage lists the system libraries it
// carries in a table of their own. In the Settings column from the rail width (back
// to About); a page of its own on phone (back to Settings).
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { SystemPart } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import { loadLicences, type LicencePart } from '../model/licences'

const parts = ref<LicencePart[]>()
const system = ref<SystemPart[]>([])
const failed = ref(false)
const { systemParts } = useAdapters()

const groups = computed(() =>
  [
    { title: '', parts: parts.value ?? [] },
    { title: 'Linux libraries in this AppImage', parts: system.value },
  ].filter((g) => g.parts.length),
)

onMounted(async () => {
  try {
    // both at once, so the second table doesn't come in later
    const [app, carried] = await Promise.all([loadLicences(), systemParts?.()])
    parts.value = app
    system.value = carried ?? []
  } catch {
    failed.value = true
  }
})
</script>

<template>
  <section aria-labelledby="licences-title">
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
      id="licences-title"
      class="text-display @rail/shell:mt-[3px] @rail/shell:text-headline"
    >
      Open-source licences
    </h1>
    <p class="mt-2.5 text-meta text-ink-2 @rail/shell:mt-2">
      Maestro and this app are built on these open-source parts. Thank you to
      everyone who made them.
    </p>

    <p v-if="failed" role="alert" class="mt-5 text-meta text-ink-2">
      The list couldn’t be loaded. It comes with the app: reload the page to try
      again.
    </p>
    <template v-for="group in groups" v-else :key="group.title">
      <h2 v-if="group.title" class="mt-7 text-section">{{ group.title }}</h2>
      <Panel class="mt-[18px] px-4 py-0 @rail/shell:mt-4 @rail/shell:px-[18px]">
        <table class="w-full border-collapse text-left">
          <thead class="sr-only">
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Version</th>
              <th scope="col">Licence</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-hair">
            <tr
              v-for="part in group.parts"
              :key="`${part.name}@${part.version}`"
            >
              <th
                scope="row"
                class="py-3 pr-3 text-left text-body leading-5 font-semibold text-ink [overflow-wrap:anywhere]"
              >
                {{ part.name }}
                <!-- on phone the version sits under the name -->
                <span
                  v-if="part.version"
                  class="mt-0.5 block text-meta font-normal text-ink-2 @rail/shell:hidden"
                  >{{ part.version }}</span
                >
              </th>
              <td
                class="hidden py-3 pr-3 text-meta whitespace-nowrap text-ink-2 @rail/shell:table-cell"
              >
                {{ part.version }}
              </td>
              <td
                class="py-3 text-right text-meta font-semibold text-ink-2 [overflow-wrap:anywhere]"
              >
                {{ part.licence }}
              </td>
            </tr>
          </tbody>
        </table>
      </Panel>
    </template>
  </section>
</template>
