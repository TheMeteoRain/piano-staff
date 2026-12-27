<script setup lang="ts">
// One filter's button and its choices, or with no `facet` all the filters
// behind one Filters button: the filters with what is chosen in each, and a
// search over every choice of them all; one opens its choices with a way
// back. Several choices of a filter can be on; the menu stays open for more. A popover, or a sheet on a phone.
import { computed, ref, watch } from 'vue'
import { FACETS, type Facet, type FacetChoice, type Facets } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { PopoverSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import FindList, { type FindChoice } from './FindList.vue'

const props = defineProps<{
  facet?: Facet
  /** the filters that have choices */
  offered: Facet[]
  choices: (facet: Facet) => FacetChoice[]
  /** how many pieces the filters leave */
  count: number
}>()
const facets = defineModel<Facets>({ required: true })
const open = defineModel<boolean>('open', { default: false })

const { countUsage } = useAdapters()
/** the filter whose choices show */
const inside = ref<Facet | undefined>(props.facet)
watch(open, (on) => on && (inside.value = props.facet))
const name = (facet: Facet) => FACETS.find((f) => f.value === facet)!.label
/** the one choice that is on, or how many are */
function chosenIn(facet: Facet) {
  const on = facets.value[facet]
  if (!on) return undefined
  if (on.length > 1)
    return props.facet ? `${name(facet)} · ${on.length}` : `${on.length} chosen`
  return props.choices(facet).find((c) => c.value === on[0])?.label
}
const chosenCount = computed(() => Object.keys(facets.value).length)

// a facet's choice as one value: "level=2"
const choicesOf = (facet: Facet, deep = false): FindChoice[] =>
  props.choices(facet).map((c) => ({
    value: `${facet}=${c.value}`,
    label: c.label,
    detail: deep
      ? `${name(facet)} · ${c.count.toLocaleString('en')}`
      : c.count.toLocaleString('en'),
    chosen: !!facets.value[facet]?.includes(c.value),
    ticks: true,
    deep,
  }))
const rows = computed<FindChoice[]>(() => {
  if (!open.value) return []
  const facet = inside.value
  if (facet)
    return [
      {
        value: `${facet}=`,
        label: `Any ${name(facet).toLowerCase()}`,
        chosen: !facets.value[facet],
        ticks: true,
      },
      ...choicesOf(facet),
    ]
  return [
    ...props.offered.map((f) => ({
      value: f,
      label: name(f),
      detail: chosenIn(f) ?? 'Any',
      chosen: !!facets.value[f],
      leads: true,
    })),
    ...props.offered.flatMap((f) => choicesOf(f, true)),
  ]
})
function pick(value: string) {
  const [facet, ...rest] = value.split('=') as [Facet, ...string[]]
  if (!rest.length) return void (inside.value = facet)
  const choice = rest.join('=')
  const { [facet]: on = [], ...next }: Facets = facets.value
  if (choice && !on.includes(choice)) countUsage('filter-used', facet)
  const chosen = on.includes(choice)
    ? on.filter((c) => c !== choice)
    : [...on, choice]
  // "Any" has no value: it takes them all off
  facets.value = choice && chosen.length ? { ...next, [facet]: chosen } : next
}
const title = computed(() => (inside.value ? name(inside.value) : 'Filters'))
const active = computed(() => (props.facet ? !!facets.value[props.facet] : chosenCount.value > 0))
</script>

<template>
  <PopoverSheet v-model:open="open" :title="title" :heading="!inside || !!facet">
    <template #trigger>
      <button
        type="button"
        :class="[
          'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control border px-3 text-control font-semibold whitespace-nowrap transition-colors duration-150 pointer-coarse:h-11',
          active
            ? 'border-transparent bg-accent-soft-solid text-accent'
            : 'border-hair bg-card text-ink pointer-fine:hover:border-hair-strong pointer-fine:hover:bg-card-hover',
        ]"
      >
        <template v-if="facet"
          ><span class="max-w-[190px] truncate">{{ chosenIn(facet) ?? name(facet) }}</span
          ><Icon name="chevron-down" :size="15"
        /></template>
        <template v-else
          ><Icon name="sliders-horizontal" :size="16" />Filters<span v-if="chosenCount">{{
            chosenCount
          }}</span></template
        >
      </button>
    </template>
    <button
      v-if="!facet && inside"
      type="button"
      class="-mt-1 mb-2 inline-flex h-9 items-center gap-1 rounded-control pe-2.5 text-title text-ink pointer-coarse:h-11 pointer-fine:hover:bg-card-hover"
      @click="inside = undefined"
    >
      <Icon name="chevron-left" :size="16" />{{ title }}
    </button>
    <FindList
      :key="inside ?? 'all'"
      :placeholder="inside ? `Find a ${name(inside).toLowerCase()}` : 'Find any filter'"
      :label="title"
      :choices="rows"
      :style="{ '--find-rows': rows.filter((r) => !r.deep).length }"
      @pick="pick"
    />
    <div v-if="!facet" class="mt-3 flex gap-2 border-t border-hair pt-3 *:flex-1">
      <Button
        kind="ghost"
        size="touch"
        label="Clear all"
        :disabled="!chosenCount"
        @press="facets = {}"
      />
      <Button
        size="touch"
        :label="`Show ${count.toLocaleString('en')} ${count === 1 ? 'score' : 'scores'}`"
        @press="open = false"
      />
    </div>
  </PopoverSheet>
</template>
