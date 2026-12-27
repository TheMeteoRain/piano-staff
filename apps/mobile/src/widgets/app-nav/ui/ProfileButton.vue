<script setup lang="ts">
// The way to Profile (and Settings inside it), in the header of every place
// the tab bar has. It opens in the tab that shows, so back returns there.
import { initials } from '@piano-staff/core'
import { activeTab, openPage } from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { Icon } from '@/shared/ui/icon'

const name = usePreference('profileName')
</script>

<template>
  <StackLayout
    class="avatar-button"
    accessibilityLabel="Profile"
    accessibilityRole="button"
    @tap="openPage('profile', activeTab)"
  >
    <Label
      v-if="initials(name)"
      :text="initials(name)"
      class="avatar-initials-button"
    />
    <Icon v-else name="user-round" :size="20" class="avatar-icon" />
  </StackLayout>
</template>
