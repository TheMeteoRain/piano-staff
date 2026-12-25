<script setup lang="ts">
// A score to look through, one page at a time, as Print prints it: its first
// page, and the ones after it engraved only once someone turns to them. The
// sheet keeps the first page's size, so turning moves nothing around it.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useAdapters } from '@/shared/adapters'
import { Button } from '@/shared/ui/button'
import type { Music } from '../model/music'
import { onFirstPage, wholes } from '../model/pictures'
import FirstPage from './FirstPage.vue'

const props = defineProps<{ music: Music; title: string; composer: string }>()
/** its first page is there */
const emit = defineEmits<{ drawn: [] }>()
const { notation } = useAdapters()
/** every page, once one after the first was asked for */
const sheets = ref<string[]>([])
/** the page shown, from 0 */
const at = ref(0)
const state = ref<'idle' | 'drawing' | 'failed'>('idle')
/** the first page is there, and holds the whole score or not */
const first = ref<'waiting' | 'all' | 'more'>('waiting')
const label = computed(() =>
  sheets.value.length ? `Page ${at.value + 1} of ${sheets.value.length}` : 'Page 1',
)
let here = true

function firstDrawn() {
  const bars = onFirstPage(props.music)
  first.value = bars && props.music.bars && bars >= props.music.bars ? 'all' : 'more'
  emit('drawn')
}
async function turn(by: 1 | -1) {
  if (!sheets.value.length) {
    const { key } = props.music
    const wanted = () => here && props.music.key === key
    state.value = 'drawing'
    const drawn = await wholes.get(props.music, notation, wanted)
    if (!wanted()) return
    sheets.value = drawn
    state.value = drawn.length ? 'idle' : 'failed'
    if (!drawn.length) return
  }
  at.value = Math.max(0, Math.min(sheets.value.length - 1, at.value + by))
}
// before FirstPage draws the new score
watch(
  () => props.music.key,
  () => {
    sheets.value = []
    at.value = 0
    state.value = 'idle'
    first.value = 'waiting'
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => (here = false))
</script>

<template>
  <div>
    <div class="grid *:col-start-1 *:row-start-1">
      <FirstPage
        :class="at > 0 && 'invisible'"
        :music="music"
        :title="title"
        :composer="composer"
        large
        @drawn="firstDrawn"
      />
      <div v-if="at > 0" class="paper rounded-xs border border-hair bg-card p-6 shadow-rest">
        <img
          :src="sheets[at]"
          :alt="`${label} of ${title}`"
          class="score-page block w-full"
          draggable="false"
        />
      </div>
    </div>
    <div v-if="first === 'more' && sheets.length !== 1" class="sticky bottom-0 mt-4 flex justify-center">
      <div
        role="group"
        aria-label="Pages"
        class="flex items-center gap-1 rounded-control border border-hair bg-card p-1 shadow-raised"
      >
        <Button
          kind="icon-plain"
          size="touch"
          icon="chevron-left"
          label="Previous page"
          :disabled="at === 0"
          class="@sidebar/shell:size-9"
          @press="turn(-1)"
        />
        <p role="status" class="min-w-[88px] text-center text-meta text-ink-2 tabular-nums">
          {{ state === 'failed' ? 'Couldn’t be loaded' : label }}
        </p>
        <Button
          kind="icon-plain"
          size="touch"
          icon="chevron-right"
          :label="state === 'failed' ? 'Try again' : 'Next page'"
          :loading="state === 'drawing'"
          :disabled="sheets.length > 0 && at === sheets.length - 1"
          class="@sidebar/shell:size-9"
          @press="turn(1)"
        />
      </div>
    </div>
  </div>
</template>
