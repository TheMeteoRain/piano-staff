<script setup lang="ts">
// One settings row: the label (and, from the rail width, a line of
// description under it) with its control on the right. 48px on phone,
// 62px wider. Rows sit in a SettingsGroup, which draws the inset dividers.
// A row with an `id` takes its text from the settings list and shows only
// when the page's search finds it, its first match on the indigo wash; on
// phone its description then shows when the match is there, or always where
// the place showing the rows, or the row itself (`described`), says so. A
// row without one (a connected keyboard) shows only while nobody searches. A `line`
// slot replaces the description with a line that shows at every width; a
// `tag` slot follows the label. A `dim` row is inactive: faded and
// aria-disabled. A row with `href` opens the browser; one with `to` opens a
// page of the app.
import { computed, inject } from 'vue'
import { RouterLink } from 'vue-router'
import { settingsView } from './view'

const props = defineProps<{
  id?: string
  label?: string
  description?: string
  dim?: boolean
  /** the description shows on phone too */
  described?: boolean
  /** the label in 600 at every width (a row that names a thing, "Maestro 3") */
  strong?: boolean
  /** the row is a link, opened in a new tab */
  href?: string
  /** the row opens this page of the app */
  to?: string
}>()
const view = inject(settingsView)!
// the first match: indigo wash bleeding 2px past the letters, in ink
const MARK = '-mx-0.5 rounded-xs bg-accent-soft-solid px-0.5 text-ink'
const row = computed(() =>
  props.id
    ? view.row(props.id)
    : view.searching()
      ? undefined
      : { label: props.label ?? '', help: props.description },
)
const highlight = (part: 'label' | 'help', text: string) => {
  const h = row.value?.highlight
  return h?.in === part
    ? [text.slice(0, h.start), text.slice(h.start, h.end), text.slice(h.end)]
    : [text]
}
</script>

<template>
  <component
    :is="to ? RouterLink : href ? 'a' : 'div'"
    v-if="row"
    v-bind="
      to ? { to } : href ? { href, target: '_blank', rel: 'noopener' } : {}
    "
    :aria-disabled="dim || undefined"
    :class="[
      'relative flex min-h-12 items-center gap-3 py-2 @rail/shell:min-h-[62px]',
      dim && 'opacity-40',
    ]"
  >
    <div class="min-w-0 flex-1">
      <p
        :class="[
          'text-[16px] leading-5 text-ink @rail/shell:text-body @rail/shell:leading-[19px] @rail/shell:font-semibold',
          strong && 'font-semibold',
        ]"
      >
        <template v-for="(part, i) in highlight('label', row.label)" :key="i"
          ><mark v-if="i === 1" :class="MARK">{{ part }}</mark
          ><template v-else>{{ part }}</template></template
        ><slot name="tag" />
      </p>
      <slot v-if="$slots.line" name="line" />
      <p
        v-else-if="row.help"
        :class="[
          'mt-[3px] text-meta text-ink-2 @rail/shell:block',
          !view.described &&
            !described &&
            row.highlight?.in !== 'help' && 'hidden',
        ]"
      >
        <template v-for="(part, i) in highlight('help', row.help)" :key="i"
          ><mark v-if="i === 1" :class="MARK">{{ part }}</mark
          ><template v-else>{{ part }}</template></template
        >
      </p>
    </div>
    <slot />
  </component>
</template>
