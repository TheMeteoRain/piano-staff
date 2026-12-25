<script setup lang="ts">
// What one deck card holds: the paper tile, the score line, the name, its
// line, how it works, then pinned to the card's bottom a drill's line on
// what a tap does, or a cheat sheet's Open. A drill's name is a button
// covering the card: a tap asks for its modes (`choose`), or starts the
// only one. A `sizer` card draws an empty frame in place of the tile; the
// deck stacks one of every card unseen to take the tallest card's height.
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import {
  chordMei,
  modesInOrder,
  percent,
  playedLabel,
  tapHint,
  type DeckItem,
  type DrillResult,
} from '@piano-staff/core'
import { DrillStaff, DrillThumbnail, topicRoute } from '@/entities/drill'
import { Icon } from '@/shared/ui/icon'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import CircleTile from './CircleTile.vue'
import KeysTile from './KeysTile.vue'

const props = defineProps<{
  item: DeckItem
  result?: DrillResult
  how: string
  round?: string
  sizer?: boolean
}>()
const emit = defineEmits<{ choose: [] }>()
const single = computed(
  () => !!props.item.drill && modesInOrder(props.item.drill.id).length === 1,
)

// the card (ExerciseDeck's, `relative`) is the button's hit area and its
// focus ring
const COVER =
  'text-left outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline-2 focus-visible:after:-outline-offset-1 focus-visible:after:outline-accent'
const PLAY_LINK =
  'flex h-12 w-full min-w-0 items-center justify-center gap-2 rounded-control bg-accent text-control font-semibold text-on-accent transition-colors duration-150 active:bg-accent-pressed'
// the frame is the page's --deck-frame tall and takes what the card has
// left over, so a card with less text gets a taller picture
const FRAME = 'flex-[1_0_var(--deck-frame,150px)]'
// the Theory card's chord, the one its drill card shows elsewhere
const CHORD = chordMei('C:major', { centred: true })
</script>

<template>
  <div class="flex flex-1 flex-col">
    <div v-if="sizer" :class="FRAME" />
    <!-- a chord's bar at a larger scale, the chord in the frame's middle;
         the bar shrinks to the frame's width when it is wider -->
    <StaffThumbnail
      v-else-if="item.drill?.kind === 'chords'"
      :class="[
        'paper',
        FRAME,
        '[--staff-space:16px] group-data-compact/deck:[--staff-space:12px]',
      ]"
      aria-hidden="true"
    >
      <DrillStaff
        :mei="CHORD"
        fit="box"
        class="h-full px-2.5 py-1 [&_.drill-staff-box]:justify-center [&_.drill-staff-box>svg]:max-w-full!"
      />
    </StaffThumbnail>
    <!-- the staff at a large scale, its notes across the frame -->
    <DrillThumbnail
      v-else-if="item.drill"
      :drill="item.drill.id"
      :class="[
        FRAME,
        '[--staff-space:10px] group-data-compact/deck:[--staff-space:8px]',
      ]"
    />
    <StaffThumbnail
      v-else-if="item.sheet"
      :class="[
        'paper',
        FRAME,
        item.sheet.tileKeys && 'flex items-center justify-center',
      ]"
      aria-hidden="true"
    >
      <KeysTile
        v-if="item.sheet.tileKeys"
        :lit="item.sheet.tileKeys"
        class="h-[min(120px,calc(100%-24px))] w-[260px]"
      />
      <DrillStaff
        v-else-if="item.sheet.tile"
        :mei="item.sheet.tile"
        fit="box"
        class="h-full px-2.5 py-1"
      />
      <CircleTile v-else class="h-full py-2" />
    </StaffThumbnail>
    <div class="mt-3.5 flex flex-col gap-1">
      <p v-if="result" class="text-meta font-semibold text-ink-2">
        <span :class="percent(result) < 80 ? 'text-warn' : 'text-ink'"
          >{{ percent(result) }}%</span
        >
        last time · {{ playedLabel(result.finishedAt) }}
      </p>
      <h2
        class="text-[24px] leading-[1.15] font-bold tracking-[-0.02em] text-ink"
      >
        <!-- the name's button covers the whole card -->
        <RouterLink
          v-if="item.drill && !sizer && single"
          :to="topicRoute(item.drill.id, modesInOrder(item.drill.id)[0]!)"
          draggable="false"
          :class="COVER"
          >{{ item.name }}</RouterLink
        >
        <button
          v-else-if="item.drill && !sizer"
          type="button"
          aria-haspopup="dialog"
          :class="COVER"
          @click="emit('choose')"
        >
          {{ item.name }}
        </button>
        <template v-else>{{ item.name }}</template>
      </h2>
      <p class="text-body leading-[1.35] text-ink-2">
        {{ item.line }}
      </p>
    </div>
    <p class="mt-2 text-control leading-[1.5] text-ink">{{ how }}</p>
    <p v-if="round" class="mt-1.5 text-meta font-semibold text-ink-2">
      {{ round }}
    </p>
    <!-- the topic's tap line and the sheet's Open sit at the bottom, in the
         same place on every card -->
    <p
      v-if="item.drill"
      class="mt-auto pt-4 text-meta font-medium text-ink-2"
      data-testid="card-hint"
    >
      {{ tapHint(item.drill.id) }}
    </p>
    <div v-else class="mt-auto pt-4" data-testid="card-actions">
      <RouterLink
        v-if="item.sheet"
        :to="{ name: 'cheat-sheet', params: { sheet: item.sheet.id } }"
        :aria-label="`Open ${item.name}`"
        :class="PLAY_LINK"
      >
        <Icon name="book-open" :size="16" />
        Open
      </RouterLink>
    </div>
  </div>
</template>
