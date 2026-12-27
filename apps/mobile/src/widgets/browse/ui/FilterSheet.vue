<script setup lang="ts">
// The filters behind the Library's Filters button, as on the web phone: a
// sheet with each filter and what is chosen in it, which opens its choices
// with a way back. Several choices of a filter can be on; the sheet stays
// open for more. A search sits above the filters, over them and every choice
// of them all, and above a filter's own long list.
import { computed, ref, watch } from 'nativescript-vue'
import {
  FACETS,
  facetChoices,
  type Facet,
  type Facets,
  type Findable,
} from '@piano-staff/core'
import { wordsIn } from '@/shared/lib/words-in'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { SearchField } from '@/shared/ui/search-field'

const props = defineProps<{
  /** what the filters narrow down */
  pieces: Findable[]
  search: string
  /** how many pieces the filters leave */
  count: number
}>()
const facets = defineModel<Facets>('facets', { required: true })
const open = defineModel<boolean>('open', { required: true })

const inside = ref<Facet>()
const looking = ref('')
watch(open, () => {
  inside.value = undefined
  looking.value = ''
})
watch(inside, () => (looking.value = ''))
const name = (facet: Facet) => FACETS.find((f) => f.value === facet)!.label
const chosenCount = computed(() => Object.keys(facets.value).length)

// worked out only while the sheet is open
const choices = computed(
  () =>
    new Map(
      open.value
        ? FACETS.map(({ value }) => [
            value,
            facetChoices(props.pieces, props.search, facets.value, value),
          ])
        : [],
    ),
)
const of = (facet: Facet) => choices.value.get(facet) ?? []
const offered = computed(() =>
  FACETS.map((f) => f.value).filter(
    // a Library all of one kind has nothing to tell apart
    (f) =>
      of(f).length > (f === 'visibility' && !facets.value.visibility ? 1 : 0),
  ),
)
/** the one choice that is on, or how many are */
function chosenIn(facet: Facet) {
  const on = facets.value[facet]
  if (!on) return 'Any'
  return on.length > 1
    ? `${on.length} chosen`
    : (of(facet).find((c) => c.value === on[0])?.label ?? on[0]!)
}
const LONG = 8
const matches = computed(() => wordsIn(looking.value))
/** the filters to open: all of them, or those the search names */
const named = computed(() => offered.value.filter((f) => matches.value(name(f))))
// shortcut: one letter finds hundreds of composers in Shared, and every row is
// a plain view; use a ListView if more than these have to show
const MOST = 60
/** the choices listed: the open filter's, or those of every filter that the
 * search finds */
const listed = computed(() =>
  inside.value
    ? of(inside.value)
        .filter((c) => matches.value(c.label))
        .map((c) => ({ ...c, facet: inside.value!, detail: String(c.count) }))
    : looking.value.trim()
      ? offered.value
          .flatMap((facet) =>
            of(facet)
              .filter((c) => matches.value(c.label))
              .map((c) => ({ ...c, facet, detail: `${name(facet)} · ${c.count}` })),
          )
          .slice(0, MOST)
      : [],
)
/** Turns a choice on or off; none given takes them all off. */
function pick(facet: Facet, choice?: string) {
  const { [facet]: on = [], ...others }: Facets = facets.value
  const next =
    choice === undefined
      ? []
      : on.includes(choice)
        ? on.filter((c) => c !== choice)
        : [...on, choice]
  facets.value = next.length ? { ...others, [facet]: next } : others
}
</script>

<template>
  <BottomSheet v-model:open="open">
    <StackLayout>
      <GridLayout
        v-if="inside"
        columns="auto, *"
        class="filter-head"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`Back to filters, ${name(inside)}`"
        @tap="inside = undefined"
      >
        <Icon col="0" name="chevron-left" :size="18" class="filter-back" />
        <Label col="1" :text="name(inside)" class="filter-title" />
      </GridLayout>
      <GridLayout v-else class="filter-head">
        <Label text="Filters" class="filter-title" />
      </GridLayout>

      <SearchField
        v-if="!inside || of(inside).length > LONG"
        v-model="looking"
        :placeholder="inside ? `Find a ${name(inside).toLowerCase()}` : 'Find any filter'"
        class="filter-search"
      />
      <ScrollView class="filter-list">
        <StackLayout>
          <GridLayout
            v-if="inside && !looking.trim()"
            columns="*, auto"
            class="filter-row"
            accessible="true"
            accessibilityRole="checkbox"
            :accessibilityLabel="`Any ${name(inside).toLowerCase()}`"
            :accessibilityState="facets[inside] ? 'unchecked' : 'checked'"
            @tap="pick(inside)"
          >
            <Label :text="`Any ${name(inside).toLowerCase()}`" class="filter-name" />
            <Icon v-if="!facets[inside]" col="1" name="check" :size="18" class="filter-check" />
          </GridLayout>
          <GridLayout
            v-for="f in inside ? [] : named"
            :key="f"
            columns="auto, *, auto"
            class="filter-row"
            accessible="true"
            accessibilityRole="button"
            :accessibilityLabel="`${name(f)}, ${chosenIn(f)}`"
            @tap="inside = f"
          >
            <Label :text="name(f)" class="filter-name" />
            <Label
              col="1"
              :text="chosenIn(f)"
              :class="['filter-detail filter-chosen', { on: facets[f] }]"
            />
            <Icon col="2" name="chevron-right" :size="18" class="filter-detail" />
          </GridLayout>
          <GridLayout
            v-for="c in listed"
            :key="`${c.facet}=${c.value}`"
            columns="*, auto, 30"
            class="filter-row"
            accessible="true"
            accessibilityRole="checkbox"
            :accessibilityLabel="`${c.label}, ${c.detail}`"
            :accessibilityState="facets[c.facet]?.includes(c.value) ? 'checked' : 'unchecked'"
            @tap="pick(c.facet, c.value)"
          >
            <Label :text="c.label" class="filter-name" />
            <Label col="1" :text="c.detail" class="filter-detail" />
            <Icon
              v-if="facets[c.facet]?.includes(c.value)"
              col="2"
              name="check"
              :size="18"
              class="filter-check"
            />
          </GridLayout>
          <Label v-if="listed.length === 0 && (inside || named.length === 0)" text="No matches" class="filter-none" />
        </StackLayout>
      </ScrollView>
      <GridLayout columns="*, 8, *" class="filter-actions">
        <Button
          col="0"
          kind="ghost"
          label="Clear all"
          :disabled="!chosenCount"
          @press="facets = {}"
        />
        <Button
          col="2"
          :label="`Show ${count} ${count === 1 ? 'score' : 'scores'}`"
          @press="open = false"
        />
      </GridLayout>
    </StackLayout>
  </BottomSheet>
</template>

<style>
.filter-head {
  height: 44;
}
.filter-title {
  vertical-align: center;
  font-family: Figtree-Bold;
  font-size: 18;
  color: var(--ink);
}
.filter-back {
  margin-right: 6;
  vertical-align: center;
  color: var(--ink);
}
.filter-search {
  margin: 4 0 8 0;
}
.filter-list {
  height: 330;
}
.filter-row {
  height: 48;
  padding: 0 4;
}
.filter-name {
  vertical-align: center;
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink);
}
.filter-detail {
  margin-left: 8;
  vertical-align: center;
  font-size: 13;
  color: var(--ink-2);
}
.filter-chosen {
  text-align: right;
}
.filter-chosen.on {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
.filter-check {
  horizontal-align: right;
  vertical-align: center;
  color: var(--accent);
}
.filter-none {
  padding: 12 4;
  font-size: 13;
  color: var(--ink-2);
}
.filter-actions {
  margin-top: 12;
}
</style>
