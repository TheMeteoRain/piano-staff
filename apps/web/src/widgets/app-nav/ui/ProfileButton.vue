<script setup lang="ts">
// Phone: the way to Profile (and Settings inside it), in the header of every
// place the tab bar has. Elsewhere the side menu has them.
import { RouterLink } from 'vue-router'
import { initials } from '@piano-staff/core'
import { useOnPhone } from '@/shared/lib/on-phone'
import { usePreference } from '@/shared/lib/preferences'
import { Icon } from '@/shared/ui/icon'

const phone = useOnPhone()
const name = usePreference('profileName')
</script>

<template>
  <RouterLink
    v-if="phone"
    to="/profile"
    aria-label="Profile"
    class="grid size-11 shrink-0 place-items-center rounded-full border border-hair-strong bg-thumb text-ink-2 pointer-fine:hover:bg-card-hover"
  >
    <span v-if="initials(name)" class="text-[15px] font-bold text-ink">{{
      initials(name)
    }}</span>
    <Icon v-else name="user-round" :size="20" />
  </RouterLink>
</template>
