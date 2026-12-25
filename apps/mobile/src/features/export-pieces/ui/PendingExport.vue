<script setup lang="ts">
// Several pieces exporting while the sheet is closed, at the top of the
// Library, as on the web phone: a progress ring, "Exporting 12 pieces" and
// the piece and format being made with the real share, until the share
// sheet opens. Ended with failures, it says so; the card reopens the sheet.
import { computed } from 'nativescript-vue'
import { FORMAT_NAMES } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import { ProgressRing } from '@/shared/ui/progress-ring'
import { useExportJob, useExportSheet } from '../model/export'

const job = useExportJob()
const open = useExportSheet()

const text = computed(() => {
  const j = job.value
  if (!j || open.value || j.pieces.length < 2) return undefined
  if (j.status === 'exporting')
    return {
      title: `Exporting ${j.pieces.length} pieces`,
      meta: j.current
        ? `${j.current.piece} of ${j.pieces.length} · ${j.current.title} · ${FORMAT_NAMES[j.current.format]}`
        : 'Packing the .zip',
      percent: `${Math.round(j.share * 100)}%`,
    }
  if (!j.failures.length) return undefined
  const whole = j.pieces.filter(
    (p) => !j.failures.some((f) => f.piece === p),
  ).length
  return {
    title: j.saved
      ? `Exported ${whole} of ${j.pieces.length} pieces`
      : `Couldn’t export ${j.pieces.length} pieces`,
    meta: 'Open to see what couldn’t be exported',
  }
})
</script>

<template>
  <GridLayout
    v-if="job && text"
    columns="auto, *, auto"
    class="pending-export"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="`${text.title}: ${text.meta}${text.percent ? ` · ${text.percent}` : ''}`"
    @tap="open = true"
  >
    <ProgressRing v-if="text.percent" col="0" :value="job.share" size="card" />
    <GridLayout v-else col="0" class="pending-export-tile">
      <Icon name="triangle-alert" :size="18" class="pending-export-warn" />
    </GridLayout>
    <StackLayout col="1" class="pending-export-text">
      <Label :text="text.title" class="pending-export-title" />
      <Label class="pending-export-meta">
        <FormattedString>
          <Span :text="text.meta" />
          <Span v-if="text.percent" :text="' · '" />
          <Span
            v-if="text.percent"
            :text="text.percent"
            class="pending-export-percent"
          />
        </FormattedString>
      </Label>
    </StackLayout>
    <Icon
      col="2"
      name="chevron-right"
      :size="16"
      class="pending-export-chevron"
    />
  </GridLayout>
</template>

<style>
.pending-export {
  padding: 14 16;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.pending-export-tile {
  width: 36;
  height: 36;
  border-radius: 8;
  background-color: var(--warn-soft);
}
.pending-export-warn {
  horizontal-align: center;
  vertical-align: center;
  color: var(--warn);
}
.pending-export-text {
  margin: 0 14;
  vertical-align: center;
}
.pending-export-title {
  font-family: Figtree-Bold;
  font-size: 16;
  color: var(--ink);
}
.pending-export-meta {
  font-size: 13;
  color: var(--ink-2);
}
.pending-export-percent {
  font-family: Figtree-SemiBold;
  color: var(--ink);
}
.pending-export-chevron {
  vertical-align: center;
  color: var(--ink-2);
}
</style>
