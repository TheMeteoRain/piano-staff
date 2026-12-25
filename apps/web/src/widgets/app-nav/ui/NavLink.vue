<script setup lang="ts">
// One sidebar item. In the 72px rail (shell narrower than "sidebar") it is a
// 48px icon square with its label as a tooltip on pointer devices; in the
// 224px sidebar the label sits beside the icon, and a count (Library's
// pieces, the collections) at the right end. While photos are read,
// `reading` (0–1) puts a 20px progress ring in place of the count, or a dot
// on the rail's icon. `current` overrides which item is the page (Collections
// steps back while a starred collection is open). A `nested` item (a starred
// collection under Collections) is a 44px square holding a 28px tile in the
// rail, and a row indented under its place in the sidebar, its icon 16px and
// its label 14px: 34px tall, growing when a long name wraps to a second line
// (then an ellipsis), with the icon and count kept on the first line.
import { RouterLink } from 'vue-router'
import { cn } from '@/shared/lib/utils'
import { ProgressRing } from '@/shared/ui/progress-ring'

// `current` stays undefined when not given, not false
withDefaults(
  defineProps<{
    to: string
    label: string
    count?: number
    reading?: number
    current?: boolean
    nested?: boolean
  }>(),
  { current: undefined },
)
</script>

<template>
  <RouterLink
    v-slot="{ href, navigate, isActive }"
    :to="to"
    custom
  >
    <a
      :href="href"
      :aria-current="
        (current ?? isActive)
          ? 'page'
          : undefined
      "
      :class="
        cn(
          'group relative flex size-12 items-center justify-center rounded-control font-medium text-ink-2 transition-[color,background-color] duration-150',
          nested
            ? 'mx-0.5 size-11 text-control full-side:mx-0 full-side:h-auto full-side:min-h-[34px] full-side:w-auto full-side:items-start full-side:justify-start full-side:py-[7.5px] full-side:gap-2.5 full-side:ps-[38px] full-side:pe-2.5'
            : 'text-body full-side:h-[38px] full-side:w-auto full-side:justify-start full-side:gap-3 full-side:px-2.5',
          'pointer-fine:not-aria-[current=page]:hover:bg-nav-hover pointer-fine:not-aria-[current=page]:hover:text-ink',
          'aria-[current=page]:bg-card aria-[current=page]:text-ink aria-[current=page]:shadow-rest',
        )
      "
      @click="navigate"
    >
      <span
        :class="[
          'relative grid shrink-0 place-content-center place-items-center group-aria-[current=page]:text-accent',
          nested
            ? 'size-7 full-side:mt-[1.5px] full-side:size-4 full-side:[&>svg]:size-full'
            : 'size-5 full-side:size-[18px] [&>svg]:size-full',
        ]"
      >
        <slot name="icon" />
        <span
          v-if="reading !== undefined"
          class="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-accent ring-2 ring-card full-side:hidden"
        />
      </span>
      <span
        :class="[
          'sr-only min-w-0 full-side:not-sr-only full-side:overflow-hidden',
          // not-sr-only resets white-space, so the one-line truncate says it again
          nested
            ? 'wrap-break-word full-side:line-clamp-2'
            : 'truncate full-side:whitespace-nowrap',
        ]"
        >{{ label }}</span
      >
      <span v-if="reading !== undefined" class="sr-only">, transcribing photos</span>
      <ProgressRing
        v-if="reading !== undefined"
        :value="reading"
        size="row"
        aria-hidden="true"
        class="ml-auto hidden! full-side:inline-grid!"
      />
      <span
        v-else-if="count !== undefined && (count > 0 || current !== undefined)"
        :class="[
          'ml-auto hidden text-meta text-ink-2 full-side:inline',
          nested && 'full-side:mt-px',
        ]"
        >{{ count }}</span
      >
      <!-- tooltip: rail only, pointer devices only -->
      <span
        aria-hidden="true"
        class="pointer-events-none absolute left-full top-1/2 z-30 ml-1.5 hidden h-[30px] -translate-y-1/2 items-center whitespace-nowrap rounded-control bg-ink px-2.5 text-meta font-semibold text-card shadow-raised before:absolute before:right-full before:top-1/2 before:-translate-y-1/2 before:border-4 before:border-transparent before:border-r-ink pointer-fine:group-hover:flex group-focus-visible:flex full-side:!hidden"
      >
        {{ label }}
      </span>
    </a>
  </RouterLink>
</template>
