<script setup lang="ts">
// Several pieces exporting while the dialog is closed, at the top of the
// Library: a progress ring, "Exporting 12 pieces" and the piece and format
// being made with the real share, until the download starts. Ended with
// failures, or made and waiting for a tap to share (any number of pieces),
// it says so; the card reopens the dialog.
import { computed } from 'vue'
import { FORMAT_NAMES, sizeLabel } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import { ProgressRing } from '@/shared/ui/progress-ring'
import { useExportDialog, useExportJob } from '../model/export'

const job = useExportJob()
const open = useExportDialog()

const text = computed(() => {
  const j = job.value
  if (!j || open.value) return undefined
  if (j.ready)
    return {
      title: 'Ready to share',
      meta: `${j.ready.file.name} · ${j.ready.files} ${j.ready.files === 1 ? 'file' : 'files'} · ${sizeLabel(j.ready.file.data.byteLength)}`,
      icon: 'file-archive' as const,
    }
  if (j.pieces.length < 2) return undefined
  if (j.status === 'exporting') {
    const percent = `${Math.round(j.share * 100)}%`
    return {
      title: `Exporting ${j.pieces.length} pieces`,
      meta: j.current
        ? `${j.current.piece} of ${j.pieces.length} · ${j.current.title} · ${FORMAT_NAMES[j.current.format]}`
        : 'Packing the .zip',
      percent,
    }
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
    icon: 'triangle-alert' as const,
  }
})
</script>

<template>
  <section
    v-if="job && text"
    aria-label="Export"
    class="relative flex items-center gap-3.5 rounded-card border border-hair bg-card px-4 py-3.5 shadow-rest"
  >
    <ProgressRing v-if="text.percent" :value="job.share" size="card" />
    <span
      v-else
      :class="[
        'grid size-9 shrink-0 place-items-center rounded-control',
        text.icon === 'file-archive'
          ? 'bg-accent-soft text-accent'
          : 'bg-warn-soft text-warn',
      ]"
    >
      <Icon :name="text.icon!" :size="18" />
    </span>
    <span class="min-w-0 flex-1">
      <span class="block text-body leading-[1.3] font-bold text-ink">{{
        text.title
      }}</span>
      <span class="block truncate text-meta leading-[1.3] text-ink-2"
        >{{ text.meta
        }}<template v-if="text.percent">
          ·
          <span class="font-semibold text-ink tabular-nums">{{
            text.percent
          }}</span></template
        ></span
      >
    </span>
    <Icon name="chevron-right" :size="16" class="text-ink-2" />
    <!-- the whole card opens the dialog -->
    <button
      type="button"
      class="absolute inset-0 rounded-card"
      :aria-label="`${text.title}: ${text.meta}${text.percent ? ` · ${text.percent}` : ''}`"
      @click="open = true"
    />
  </section>
</template>
