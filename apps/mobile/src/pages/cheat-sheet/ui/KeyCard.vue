<script setup lang="ts">
// One key on the key signatures sheet: its grand staff with only the key
// signature on paper, the major and relative minor names, the accidentals,
// and the key that sounds the same, if any. A tap lights its names in turn
// (`lit`), the card taking an accent border meanwhile.
import { grandStaffKeyMei, type KeySignature } from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { usePressed } from '@/shared/lib/pressed'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'

const props = defineProps<{ k: KeySignature; lit?: 'major' | 'minor' }>()
defineEmits<{ hear: [] }>()
const { paperClass } = useNotationPaper()
const { pressed, onTouch } = usePressed()
const mei = grandStaffKeyMei(props.k.key.id)
</script>

<template>
  <GridLayout
    columns="150, *"
    :class="['key-card', { 'key-card-lit': lit, 'key-card-pressed': pressed }]"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="k.spoken"
    @tap="$emit('hear')"
    @touch="onTouch"
  >
    <StaffThumbnail col="0" :class="['key-card-staff', paperClass]">
      <DrillStaff :mei="mei" crop class="key-card-music" />
    </StaffThumbnail>
    <StackLayout col="1" class="key-card-text">
      <Label
        :text="k.major"
        :class="['key-card-major', { 'key-card-on': lit === 'major' }]"
      />
      <Label
        :text="k.minor"
        :class="['key-card-minor', { 'key-card-on': lit === 'minor' }]"
      />
      <Label :text="k.accidentals" textWrap="true" class="key-card-detail" />
      <Label
        v-if="k.soundsTheSameAs"
        :text="`Sounds the same as ${k.soundsTheSameAs}`"
        textWrap="true"
        class="key-card-same"
      />
    </StackLayout>
  </GridLayout>
</template>

<style>
.key-card {
  margin-bottom: 12;
  padding: 12;
  border-radius: var(--rounded-card);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.key-card-pressed {
  background-color: var(--thumb);
  border-color: var(--hair-strong);
}
.key-card-lit {
  border-color: var(--accent);
}
.key-card-staff {
  height: 80;
}
.key-card-music {
  margin: 2 6;
}
.key-card-text {
  margin-left: 14;
  vertical-align: center;
}
.key-card-major {
  font-family: Figtree-Bold;
  font-size: 17;
  color: var(--ink);
}
.key-card-minor {
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink-2);
}
.key-card-on {
  color: var(--accent);
}
.key-card-detail {
  margin-top: 6;
  font-size: 13;
  color: var(--ink-2);
}
.key-card-same {
  margin-top: 4;
  font-size: 12;
  color: var(--ink-2);
}
</style>
