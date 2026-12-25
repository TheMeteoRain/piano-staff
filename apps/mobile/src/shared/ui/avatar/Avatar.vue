<script setup lang="ts">
// A profile avatar: initials on the thumb fill with a strong hairline, or a
// generic person icon without initials. S 22pt, M 32pt, L 56pt.
import { computed } from 'nativescript-vue'
import { Icon } from '../icon'

const props = defineProps<{ initials?: string; size: 'S' | 'M' | 'L' }>()
const SIZES = { S: [22, 9, 12], M: [32, 12, 18], L: [56, 20, 28] } as const
const dims = computed(() => SIZES[props.size])
</script>

<template>
  <GridLayout
    :width="dims[0]"
    :height="dims[0]"
    :borderRadius="dims[0] / 2"
    class="avatar"
  >
    <Label
      v-if="initials"
      :text="initials"
      :fontSize="dims[1]"
      class="avatar-initials"
    />
    <Icon v-else name="user-round" :size="dims[2]" class="avatar-glyph" />
  </GridLayout>
</template>

<style>
.avatar {
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--thumb);
}
.avatar-initials,
.avatar-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink);
}
.avatar-initials {
  font-family: Figtree-SemiBold;
}
.avatar-glyph {
  color: var(--ink-2);
}
</style>
