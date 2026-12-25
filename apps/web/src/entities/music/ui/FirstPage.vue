<script setup lang="ts">
// A score's first page as a sheet of paper: its title and composer (the
// slots mark what a search found), then the page as printed. The paper is
// white in dark mode too, unless Settings has the music match the theme.
import { onBeforeUnmount, ref, watch } from 'vue'
import { useAdapters } from '@/shared/adapters'
import type { Music } from '../model/music'
import { pages } from '../model/pictures'

const props = defineProps<{
  music: Music
  title: string
  composer: string
  /** read as a page rather than a small picture of one */
  large?: boolean
}>()
/** the page is there */
const emit = defineEmits<{ drawn: [] }>()
const { notation } = useAdapters()
const url = ref('')
const failed = ref(false)
let here = true
async function draw(key: string) {
  failed.value = false
  url.value = pages.has(props.music) ?? ''
  if (url.value) return emit('drawn')
  const wanted = () => here && props.music.key === key
  const drawn = await pages.get(props.music, notation, wanted)
  if (!wanted()) return
  url.value = drawn
  failed.value = !drawn
  if (drawn) emit('drawn')
}
watch(() => props.music.key, draw, { immediate: true })
onBeforeUnmount(() => (here = false))
</script>

<template>
  <div
    class="paper overflow-hidden rounded-xs border border-hair bg-card text-center text-ink shadow-rest"
    :class="large ? 'px-6 pt-7 pb-6' : 'px-2.5 pt-3.5'"
  >
    <p
      class="font-bold tracking-[-0.01em] text-balance"
      :class="large ? 'text-[20px] leading-tight' : 'line-clamp-2 text-control leading-[1.2]'"
    >
      <slot name="title">{{ title }}</slot>
    </p>
    <p
      class="text-ink-2"
      :class="large ? 'mt-1 mb-3.5 text-meta' : 'mt-[3px] mb-2 truncate text-tab'"
    >
      <slot name="composer">{{ composer }}</slot>
    </p>
    <img
      v-if="url"
      :src="url"
      :alt="large ? `The first page of ${title}` : ''"
      class="score-page block w-full"
      draggable="false"
    />
    <p v-else-if="failed && large" class="py-10 text-control text-ink-2">
      This page couldn’t be loaded.
      <button type="button" class="font-semibold text-accent" @click="draw(music.key)">
        Try again
      </button>
    </p>
  </div>
</template>
