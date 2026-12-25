<script setup lang="ts">
// The menu of a topic's modes, 8px under its trigger (the default slot, a
// DropdownMenuTrigger) and at least its width: the main mode first on the accent
// wash (Play, or Flash cards on the key signature topics), then the rest.
import { useRouter } from 'vue-router'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
} from 'reka-ui'
import {
  modeLabel,
  modesInOrder,
  percent,
  playedLabel,
  sheetName,
  type Drill,
  type DrillResult,
  type ExerciseMode,
} from '@piano-staff/core'
import { topicRoute } from '@/entities/drill'
import { Icon } from '@/shared/ui/icon'
import { MODE_ICON } from './topic-modes'

const props = defineProps<{ drill: Drill; result?: DrillResult }>()
const router = useRouter()
const modes = modesInOrder(props.drill.id)

/** Play's last result, Look up's sheet; Flash cards has none. */
function meta(mode: ExerciseMode) {
  if (mode === 'look') return sheetName(props.drill.id)
  if (mode === 'play' && props.result)
    return `${percent(props.result)}% · ${playedLabel(props.result.finishedAt)}`
  return ''
}
</script>

<template>
  <DropdownMenuRoot :modal="false">
    <slot />
    <DropdownMenuPortal>
      <DropdownMenuContent
        side="bottom"
        align="start"
        :side-offset="8"
        class="z-50 flex min-w-[220px] w-(--reka-dropdown-menu-trigger-width) flex-col gap-0.5 rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
      >
        <DropdownMenuItem
          v-for="(mode, i) in modes"
          :key="mode"
          :data-mode="mode"
          :class="[
            'flex h-11 cursor-pointer items-center gap-2.5 rounded-control px-2.5 outline-none transition-colors duration-150',
            i === 0
              ? 'bg-accent-soft data-highlighted:ring-1 data-highlighted:ring-accent data-highlighted:ring-inset'
              : 'data-highlighted:bg-thumb',
          ]"
          @select="router.push(topicRoute(drill.id, mode))"
        >
          <span
            :class="[
              'grid size-7 shrink-0 place-items-center rounded-control',
              i === 0 ? 'bg-accent text-on-accent' : 'text-accent',
            ]"
          >
            <Icon
              :name="MODE_ICON[mode]"
              :size="mode === 'play' ? 12 : 16"
              :fill="mode === 'play' ? 'currentColor' : 'none'"
            />
          </span>
          <span class="flex-1 text-control font-semibold whitespace-nowrap text-ink">{{
            modeLabel(mode)
          }}</span>
          <span class="truncate text-meta text-ink-2">{{ meta(mode) }}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
