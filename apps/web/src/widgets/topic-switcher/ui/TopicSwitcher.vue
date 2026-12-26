<script setup lang="ts">
// The topic in a bar or a sheet's title as a button with a chevron
// (FEATURES.md › Flash cards › Switching topic or mode). It opens a menu:
// a Look up | Flash cards | Play Segmented with the current mode selected,
// then the topics, the current one checked (Play lists only the staff
// topics, Look up the key signatures once). Picking a topic goes straight to it in the chosen mode. A
// popover under the button, a bottom sheet on a phone. The
// default slot is the button's text (the topic's name by default). On touch
// the button takes taps 44px tall, however small its text.
import { computed, ref, watch, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import {
  PopoverAnchor,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
} from 'reka-ui'
import { ownPress } from '@/shared/lib/own-press'
import {
  EXERCISE_MODES,
  TOPICS,
  drill as findDrill,
  topicModes,
  topicSheet,
  type DrillId,
  type ExerciseMode,
} from '@piano-staff/core'
import { topicRoute } from '@/entities/drill'
import { useOnPhone } from '@/shared/lib/on-phone'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'

const props = defineProps<{ topic: DrillId; mode: ExerciseMode }>()

const router = useRouter()
const open = ref(false)
const sheet = useOnPhone()

// the mode the list goes to; back to the current one each time it opens
const chosen = ref<string>(props.mode)
watch(open, (o) => {
  if (o) chosen.value = props.mode
})

// Look up lists the key signatures once, as they share a sheet; the current
// key signature topic stands for it
const shown = computed<{ id: DrillId; name: string }[]>(() => {
  const mode = chosen.value as ExerciseMode
  const topics = TOPICS.filter((d) => topicModes(d.id).includes(mode))
  if (mode !== 'look') return topics
  const isKeys = (id: DrillId) => topicSheet(id) === 'key-signatures'
  return [
    ...topics.filter((d) => !isKeys(d.id)),
    {
      id: isKeys(props.topic) ? props.topic : 'keys-mixed',
      name: 'Key signatures',
    },
  ]
})
const firstKeys = computed(
  () => shown.value.find((d) => topicSheet(d.id) === 'key-signatures')?.id,
)
const name = computed(() => findDrill(props.topic)!.name)

function pick(id: DrillId) {
  open.value = false
  if (id === props.topic && chosen.value === props.mode) return
  void router.push(topicRoute(id, chosen.value as ExerciseMode))
}
const button = useTemplateRef('button')
const onButton = ownPress(() => button.value)
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverAnchor as-child>
      <button
        ref="button"
        type="button"
        aria-haspopup="dialog"
        :aria-expanded="open"
        data-testid="topic-switcher"
        class="relative -mx-1 flex w-fit max-w-full min-w-0 items-center gap-1 rounded-control px-1 text-left pointer-fine:hover:bg-accent-soft pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2"
        @click="open = !open"
      >
        <span class="min-w-0 truncate @rail/shell:shrink-0"><slot>{{ name }}</slot></span>
        <Icon
          name="chevron-down"
          :size="16"
          :class="[
            'shrink-0 text-ink-2 transition-transform duration-200',
            open && !sheet && 'rotate-180',
          ]"
        />
      </button>
    </PopoverAnchor>
    <PopoverPortal v-if="!sheet">
      <PopoverContent
        side="bottom"
        align="start"
        :side-offset="6"
        :collision-padding="16"
        aria-label="Switch topic or mode"
        class="z-50 w-[300px] rounded-card border border-hair bg-card p-2 text-ink shadow-raised outline-none data-[state=open]:animate-pop-in"
        @interact-outside="onButton"
      >
        <SegmentedControl
          v-model="chosen"
          :items="EXERCISE_MODES"
          fill
          aria-label="Mode"
        />
        <ul class="mt-1.5 flex flex-col" aria-label="Topics">
          <li
            v-for="d in shown"
            :key="d.id"
            :class="d.id === firstKeys && 'mt-1 border-t border-hair pt-1'"
          >
            <button
              type="button"
              :aria-current="d.id === topic || undefined"
              :class="[
                'flex h-9 w-full items-center gap-2 rounded-control pr-2.5 pl-2 text-left text-control pointer-coarse:h-11 pointer-fine:hover:bg-thumb',
                d.id === topic
                  ? 'bg-accent-soft font-semibold text-ink'
                  : 'font-medium',
              ]"
              @click="pick(d.id)"
            >
              <Icon
                name="check"
                :size="16"
                :class="['shrink-0 text-accent', d.id !== topic && 'invisible']"
              />
              {{ d.name }}
            </button>
          </li>
        </ul>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>

  <BottomSheet v-if="sheet" v-model:open="open" title="Switch topic or mode" title-class="text-title">
    <SegmentedControl
      v-model="chosen"
      :items="EXERCISE_MODES"
      fill
      aria-label="Mode"
    />
    <ul class="mt-2 flex flex-col" aria-label="Topics">
      <li
        v-for="d in shown"
        :key="d.id"
        :class="d.id === firstKeys && 'mt-1 border-t border-hair pt-1'"
      >
        <button
          type="button"
          :aria-current="d.id === topic || undefined"
          :class="[
            'flex h-11 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-body',
            d.id === topic ? 'bg-accent-soft font-semibold' : 'font-medium',
          ]"
          @click="pick(d.id)"
        >
          <Icon
            name="check"
            :size="18"
            :class="['shrink-0 text-accent', d.id !== topic && 'invisible']"
          />
          {{ d.name }}
        </button>
      </li>
    </ul>
  </BottomSheet>
</template>
