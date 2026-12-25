<script setup lang="ts">
// Which score of a piece in Shared is picked: its level, and what it is; with
// several, a button that opens them all with a search by level or name.
import { computed, ref } from 'vue'
import { LEVELS, type SharedPiece, type SharedVersion } from '@piano-staff/core'
import { PopoverSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'
import type { SharedBrowsing } from '../model/shared'
import FindList from './FindList.vue'

const props = defineProps<{ piece: SharedPiece; shared: SharedBrowsing }>()
const open = ref(false)
const version = computed(() => props.shared.versionOf(props.piece))
const versions = computed(() => props.shared.choicesOf(props.piece))
const measures = (v: SharedVersion) => `${v.bars} ${v.bars === 1 ? 'measure' : 'measures'}`
const name = (v: SharedVersion) => [LEVELS[v.level], v.name].filter(Boolean).join(' · ')
const facts = computed(() =>
  [
    measures(version.value),
    props.piece.keys?.[0],
    props.piece.time,
    versions.value.length > 1 &&
      `${versions.value.indexOf(version.value) + 1} of ${versions.value.length} versions`,
  ]
    .filter(Boolean)
    .join(' · '),
)
const choices = computed(() =>
  versions.value.map((v) => ({
    value: v.id,
    label: LEVELS[v.level] ?? '',
    detail: measures(v),
    line: v.name,
    chosen: v.id === version.value.id,
  })),
)
function pick(id: string) {
  props.shared.pick(props.piece, id)
  open.value = false
}
</script>

<template>
  <div class="min-w-0">
    <PopoverSheet v-if="versions.length > 1" v-model:open="open" title="Versions">
      <template #trigger>
        <button
          type="button"
          class="-my-2 flex max-w-full items-center gap-1.5 rounded-xs py-2 text-control font-semibold text-ink"
        >
          <span class="truncate">{{ name(version) }}</span>
          <Icon name="chevron-down" :size="16" class="shrink-0 text-ink-2" />
        </button>
      </template>
      <FindList
        placeholder="Find a level or name"
        label="Versions"
        :choices="choices"
        :style="{ '--find-rows': versions.length, '--find-row': '58px' }"
        @pick="pick"
      />
    </PopoverSheet>
    <p v-else class="truncate text-control font-semibold text-ink">{{ name(version) }}</p>
    <p class="truncate text-meta text-ink-2 @max-[960px]/shell:hidden">{{ facts }}</p>
  </div>
</template>
