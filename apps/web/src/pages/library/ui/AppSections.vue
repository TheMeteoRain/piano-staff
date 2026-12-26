<script setup lang="ts">
// Under the empty library: what the rest of the app is for, a heading and
// one card for each place, which opens it (DESIGN.md, Every way in).
import { RouterLink } from 'vue-router'
import { Icon, type IconName } from '@/shared/ui/icon'

const SECTIONS: {
  title: string
  icon: IconName
  name: string
  about: string
  to: string
}[] = [
  {
    title: 'Exercise music reading',
    icon: 'target',
    name: 'Exercises',
    about:
      'Short drills for notes, key signatures and chords, with flash cards and sheets to look things up.',
    to: '/exercises',
  },
  {
    title: 'Track your progress',
    icon: 'chart-no-axes-column-increasing',
    name: 'Progress',
    about:
      'Your practice time day by day, your score in each drill and what you miss most.',
    to: '/progress',
  },
  {
    title: 'Organise scores into collections',
    icon: 'bookmark',
    name: 'Collections',
    about:
      'Keep scores together, like a recital programme or everything for an exam. A score can be in several collections.',
    to: '/collections',
  },
  {
    title: 'Get to know the app',
    icon: 'user-round',
    name: 'Profile',
    about:
      'Your first steps to try one by one, how much you have practised lately, and your account.',
    to: '/profile',
  },
]
</script>

<template>
  <div class="flex flex-col gap-7">
    <section v-for="s in SECTIONS" :key="s.to" :aria-label="s.title">
      <h2 class="text-section text-balance">{{ s.title }}</h2>
      <RouterLink
        :to="s.to"
        class="mt-3 flex min-h-[74px] items-center gap-3 rounded-card border border-hair bg-card px-3.5 py-3 shadow-rest transition-[background-color,border-color,box-shadow] duration-150 active:bg-thumb @rail/shell:gap-3.5 @rail/shell:p-[18px] pointer-fine:hover:border-hair-strong pointer-fine:hover:bg-card-hover pointer-fine:hover:shadow-raised"
      >
        <span
          class="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
        >
          <Icon :name="s.icon" :size="20" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-title font-bold text-ink">{{ s.name }}</span>
          <span class="mt-0.5 block text-meta text-ink-2">{{ s.about }}</span>
        </span>
        <Icon name="chevron-right" :size="18" class="shrink-0 text-ink-2" />
      </RouterLink>
    </section>
  </div>
</template>
