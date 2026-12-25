<script setup lang="ts">
// One key on the key signatures sheet: its grand staff with only the key
// signature on white paper, the major and relative minor names, the
// accidentals, and the key that sounds the same, if any. The card is a
// button that plays the key's chords; `lit` names the chord sounding now,
// whose name turns accent while the card takes an accent border.
import type { KeySignature } from '@piano-staff/core'
import { grandStaffKeyMei } from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'

const props = defineProps<{ k: KeySignature; lit?: 'major' | 'minor' }>()
defineEmits<{ hear: [] }>()
const mei = grandStaffKeyMei(props.k.key.id)
</script>

<template>
  <button
    type="button"
    :aria-label="k.spoken"
    :class="[
      'group flex min-w-0 items-center gap-3.5 rounded-card border bg-card p-3 text-left shadow-rest transition-[translate,box-shadow,border-color,background-color] duration-200 ease-[cubic-bezier(.2,.8,.2,1)] active:bg-thumb pointer-fine:hover:-translate-y-0.5 pointer-fine:hover:shadow-raised',
      lit
        ? 'border-accent'
        : 'border-hair active:border-hair-strong pointer-fine:hover:border-hair-strong',
    ]"
    @click="$emit('hear')"
  >
    <StaffThumbnail
      class="paper h-20 w-[150px] shrink-0 [--staff-space:5px] @rail/shell:w-[132px] @sidebar/shell:h-[88px] @sidebar/shell:w-[168px]"
    >
      <DrillStaff :mei="mei" fit="box" class="h-full overflow-hidden px-1.5" />
    </StaffThumbnail>
    <span class="min-w-0 flex-1" aria-hidden="true">
      <span
        :data-lit="lit === 'major' || undefined"
        :class="[
          'block text-[17px]/[23px] font-bold transition-colors duration-150',
          lit === 'major' ? 'text-accent' : 'text-ink',
        ]"
        >{{ k.major }}</span
      >
      <span
        :data-lit="lit === 'minor' || undefined"
        :class="[
          'block text-body/5 font-medium transition-colors duration-150',
          lit === 'minor' ? 'text-accent' : 'text-ink-2',
        ]"
        >{{ k.minor }}</span
      >
      <span class="mt-1.5 block text-meta text-ink-2">{{ k.accidentals }}</span>
      <span v-if="k.soundsTheSameAs" class="mt-1 block text-label font-normal text-ink-2"
        >Sounds the same as {{ k.soundsTheSameAs }}</span
      >
    </span>
  </button>
</template>
