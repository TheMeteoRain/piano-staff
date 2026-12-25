<script setup lang="ts">
// The bar while choosing pieces (FEATURES.md › Organising the Library ›
// Adding several; DESIGN.md, Export): "3 pieces selected", a divider, then
// Move, Add to collection, Export… and Delete (ghosts, 40px, Delete in the
// warn colour), each disabled with nothing chosen (the bar then reads
// "Choose pieces"). Move and Add to collection open their choices above the
// bar; the open one takes the wash. Centred on the main column 24px above
// the bottom. In a narrow window it spans the column, and its actions take a
// row under the count. On a phone, 12px above the tab bar, it is one row:
// "2 selected" ("2" where that has no
// room), then Move, Add to… (ghosts) and Export…
// (primary), all 36px, and a 44px bin for Delete; the choices open in sheets
// (`stage`, `collect`). Choosing pieces to add to a collection (`addTo`,
// its name), the bar has the one primary Add to Recital in May. It pops in
// when choosing starts, and travelling lights (style.css) circle its
// outline the whole time, so the bar is noticed at the bottom of the page.
import type { Choice } from '@/shared/ui/choice'
import { ChoiceMenu } from '@/shared/ui/choice'
import { Button } from '@/shared/ui/button'

defineProps<{
  count: number
  phone: boolean
  stages: Choice[]
  collections?: Choice[]
  addTo?: string
}>()
const emit = defineEmits<{
  export: []
  stage: []
  collect: []
  add: []
  delete: []
}>()

const OPEN =
  'data-[state=open]:border-accent data-[state=open]:bg-accent-soft data-[state=open]:text-accent'
</script>

<template>
  <div
    class="pointer-events-none fixed right-0 bottom-[calc(36px+var(--tab-bar)+env(safe-area-inset-bottom))] left-0 z-30 flex justify-center px-4 @rail/shell:bottom-6 @rail/shell:left-[72px] @sidebar/shell:left-[224px]"
  >
    <div
      role="toolbar"
      aria-label="Chosen pieces"
      :class="
        phone
          ? 'h-14 gap-1.5'
          : addTo
            ? 'h-14 gap-2'
            : 'flex-wrap gap-2 py-2 @rail/shell:h-14 @rail/shell:flex-nowrap @rail/shell:py-0'
      "
      class="travelling-lights pointer-events-auto relative flex animate-pop-in w-full items-center rounded-card border border-hair bg-card ps-4 pe-2 shadow-raised @rail/shell:w-auto @rail/shell:gap-2.5 @rail/shell:pe-2.5"
    >
      <p
        :class="!phone && !addTo && 'basis-full @rail/shell:basis-0'"
        class="flex-1 text-body font-semibold whitespace-nowrap text-ink @rail/shell:me-0.5"
        aria-live="polite"
      >
        <template v-if="phone"
          >{{ count
          }}<span
            :class="count > 9 ? 'max-[429px]:sr-only' : 'max-[379px]:sr-only'"
          >
            selected</span
          ></template
        >
        <template v-else>{{
          count === 0
            ? 'Choose pieces'
            : `${count} ${count === 1 ? 'piece' : 'pieces'} selected`
        }}</template>
      </p>
      <span
        class="hidden h-6 w-px bg-hair @rail/shell:block"
        aria-hidden="true"
      />
      <Button
        v-if="addTo"
        :label="`Add to ${addTo}`"
        :size="phone ? 'sm' : 'md'"
        :disabled="count === 0"
        class="max-w-[60vw] truncate"
        @press="emit('add')"
      />
      <template v-else-if="phone">
        <Button
          kind="ghost"
          size="sm"
          label="Move"
          :disabled="count === 0"
          class="px-2!"
          @press="emit('stage')"
        />
        <Button
          v-if="collections"
          kind="ghost"
          size="sm"
          label="Add to…"
          :disabled="count === 0"
          class="px-2!"
          @press="emit('collect')"
        />
        <Button
          label="Export…"
          size="sm"
          :disabled="count === 0"
          class="px-2!"
          @press="emit('export')"
        />
        <Button
          kind="icon"
          size="touch"
          icon="trash-2"
          label="Delete"
          :disabled="count === 0"
          class="text-warn"
          @press="emit('delete')"
        />
      </template>
      <template v-else>
        <ChoiceMenu :items="stages" side="top" align="center">
          <Button
            kind="ghost"
            label="Move"
            :disabled="count === 0"
            :class="[OPEN, 'max-[699px]:px-3']"
          />
        </ChoiceMenu>
        <ChoiceMenu
          v-if="collections"
          :items="collections"
          :width="250"
          boxes
          side="top"
          align="center"
        >
          <Button
            kind="ghost"
            label="Add to collection"
            :disabled="count === 0"
            :class="[OPEN, 'max-[699px]:px-3']"
          />
        </ChoiceMenu>
        <Button
          kind="ghost"
          label="Export…"
          :disabled="count === 0"
          class="max-[699px]:px-3"
          @press="emit('export')"
        />
        <Button
          kind="ghost"
          label="Delete"
          :disabled="count === 0"
          class="text-warn max-[699px]:px-3"
          @press="emit('delete')"
        />
      </template>
    </div>
  </div>
</template>
