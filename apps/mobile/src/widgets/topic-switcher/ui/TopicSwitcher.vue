<script setup lang="ts">
// The topic in a bar or a sheet's title as a button with a chevron, as on
// the web phone (FEATURES.md › Flash cards › Switching topic or mode). It
// opens a bottom sheet: a Look up | Flash cards | Play switch with the
// current mode selected, then the topics, the current one checked (Play
// lists only the staff topics). Picking a topic opens it in the chosen
// mode. `text` is the button's text; `titleClass` styles it.
import { computed, ref, watch } from 'nativescript-vue'
import {
  EXERCISE_MODES,
  TOPICS,
  topicModes,
  topicName,
  type DrillId,
  type ExerciseMode,
} from '@piano-staff/core'
import { openTopic } from '@/entities/drill'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'

const props = defineProps<{
  topic: DrillId
  mode: ExerciseMode
  text: string
  titleClass?: string
}>()

const open = ref(false)
// the mode the list goes to; back to the current one each time it opens
const chosen = ref<string>(props.mode)
watch(open, (o) => {
  if (o) chosen.value = props.mode
})
const shown = computed(() =>
  TOPICS.filter((d) => topicModes(d.id).includes(chosen.value as ExerciseMode)),
)

function pick(id: DrillId) {
  open.value = false
  if (id === props.topic && chosen.value === props.mode) return
  openTopic(id, chosen.value as ExerciseMode)
}
</script>

<template>
  <StackLayout
    orientation="horizontal"
    horizontalAlignment="left"
    class="switcher"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="text"
    accessibilityHint="Switch topic or mode"
    @tap="open = true"
  >
    <Label :text="text" :class="['switcher-text', titleClass]" />
    <Icon name="chevron-down" :size="16" class="switcher-chevron" />
    <BottomSheet v-model:open="open" title="Switch topic or mode">
      <StackLayout>
        <SegmentedControl v-model="chosen" :items="EXERCISE_MODES" fill />
        <GridLayout
          v-for="d in shown"
          :key="d.id"
          columns="28, *"
          :class="[
            'switcher-row',
            {
              'switcher-on': d.id === topic,
              'switcher-divided': d.id === 'keys-sharps',
            },
          ]"
          accessible="true"
          accessibilityRole="button"
          :accessibilityLabel="topicName(d)"
          :accessibilityState="d.id === topic ? 'selected' : undefined"
          @tap="pick(d.id)"
        >
          <Icon
            v-if="d.id === topic"
            col="0"
            name="check"
            :size="18"
            class="switcher-check"
          />
          <Label col="1" :text="topicName(d)" class="switcher-name" />
        </GridLayout>
      </StackLayout>
    </BottomSheet>
  </StackLayout>
</template>

<style>
.switcher {
  /* a 44pt touch area that takes only its text's height in the layout */
  padding: 12 0;
  margin: -12 0;
}
.switcher-text {
  vertical-align: center;
}
.switcher-chevron {
  margin-left: 4;
  vertical-align: center;
  color: var(--ink-2);
}
.switcher-row {
  height: 44;
  margin-top: 4;
  padding: 0 10;
  border-radius: var(--rounded-control);
}
.switcher-divided {
  margin-top: 8;
  border-top-width: 1;
  border-color: var(--hair);
}
.switcher-on {
  background-color: var(--accent-soft);
}
.switcher-check {
  vertical-align: center;
  color: var(--accent);
}
.switcher-name {
  vertical-align: center;
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink);
}
.switcher-on .switcher-name {
  font-family: Figtree-SemiBold;
}
</style>
