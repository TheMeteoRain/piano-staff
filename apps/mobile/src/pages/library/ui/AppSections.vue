<script setup lang="ts">
// Under the empty library, as on the web phone: what the rest of the app is
// for, a heading and one card for each place, which opens it.
import { activeTab, openPage } from '@/shared/lib/navigation'
import { Icon, type IconName } from '@/shared/ui/icon'

const SECTIONS: {
  title: string
  icon: IconName
  name: string
  about: string
  open: () => void
}[] = [
  {
    title: 'Exercise music reading',
    icon: 'target',
    name: 'Exercises',
    about:
      'Short drills for notes, key signatures and chords, with flash cards and sheets to look things up.',
    open: () => (activeTab.value = 'exercises'),
  },
  {
    title: 'Track your progress',
    icon: 'chart-no-axes-column-increasing',
    name: 'Progress',
    about:
      'Your practice time day by day, your score in each drill and what you miss most.',
    open: () => (activeTab.value = 'progress'),
  },
  {
    title: 'Organise scores into collections',
    icon: 'bookmark',
    name: 'Collections',
    about:
      'Keep scores together, like a recital programme or everything for an exam. A score can be in several collections.',
    open: () => (activeTab.value = 'collections'),
  },
  {
    title: 'Get to know the app',
    icon: 'user-round',
    name: 'Profile',
    about:
      'Your first steps to try one by one, how much you have practised lately, and your account.',
    open: () => openPage('profile', 'library'),
  },
]
</script>

<template>
  <StackLayout>
    <StackLayout v-for="(s, i) in SECTIONS" :key="s.name" :class="{ 'app-section': i > 0 }">
      <Label :text="s.title" textWrap="true" class="first-import-title" />
      <GridLayout
        columns="40, *, auto"
        class="first-import-way"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`Open ${s.name}`"
        @tap="s.open()"
      >
        <GridLayout col="0" class="first-import-tile">
          <Icon :name="s.icon" :size="20" class="first-import-glyph" />
        </GridLayout>
        <StackLayout col="1" class="first-import-text">
          <Label :text="s.name" class="first-import-name" />
          <Label :text="s.about" textWrap="true" class="first-import-about" />
        </StackLayout>
        <Icon col="2" name="chevron-right" :size="18" class="first-import-chevron" />
      </GridLayout>
    </StackLayout>
  </StackLayout>
</template>

<style>
.app-section {
  margin-top: 28;
}
.first-import-chevron {
  vertical-align: center;
  color: var(--ink-2);
}
</style>
