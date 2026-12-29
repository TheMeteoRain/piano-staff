<script setup lang="ts">
// What a practice shortcut just did ("Measure 4", "Tempo 85% · ♩. = 48", "Sound
// off"), as an Overlay pill: the control's icon and the result, with a
// tempo's beat unit drawn. Screen readers hear it from the page's own status
// line, so the pill itself is hidden from them.
import type { MarkedBeat } from '@piano-staff/core'
import { BeatUnit } from '@/shared/ui/beat-unit'
import { Icon, type IconName } from '@/shared/ui/icon'

defineProps<{
  icon: IconName
  text: string
  beat?: Omit<MarkedBeat, 'clicks'>
}>()
</script>

<template>
  <p
    aria-hidden="true"
    class="flex h-8 items-center gap-2 rounded-control border border-hair bg-card px-3 text-control font-semibold whitespace-nowrap text-ink shadow-raised"
    data-testid="shortcut-pill"
  >
    <Icon
      :name="icon"
      :size="icon === 'play' || icon === 'pause' ? 12 : 16"
      :fill="icon === 'play' || icon === 'pause' ? 'currentColor' : 'none'"
      class="shrink-0 text-ink-2"
    />
    <span
      >{{ text
      }}<template v-if="beat">
        · <BeatUnit :quarters="beat.quarters" /> = {{ beat.bpm }}</template
      ></span
    >
  </p>
</template>
