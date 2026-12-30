<script setup lang="ts">
// First steps (FEATURES.md › First steps): the basics in four groups and
// the account, all optional, and last a MIDI keyboard to connect, one open at a time, with each group's optional
// steps under a line. Once the
// basics are done only the optional steps stay, as Next challenges, and with
// those done too nothing shows. Hide leaves the heading, with Show. Pressing a step opens the place for it; one
// that needs another first is muted and says which.
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, type RouteLocationRaw } from 'vue-router'
import {
  firstSteps,
  firstStepsDone,
  type FirstStep,
  type FirstStepGroup,
  type Kept,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { tried } from '@/shared/lib/tried'
import { usePreference } from '@/shared/lib/preferences'
import { Icon, type IconName } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'

// signing in is done on Profile itself
const emit = defineEmits<{ signIn: []; read: [] }>()

const { account, midi, scores, practice, drillResults, collections, preferences } =
  useAdapters()
const shown = usePreference('firstSteps')
const kept = ref<Kept>()
const groups = ref<FirstStepGroup[]>([])
const open = ref<string>()
const left = (steps: FirstStep[]) => steps.some((s) => !s.done)
const user = ref(account?.user())
onUnmounted(account?.watch((now) => (user.value = now)) ?? (() => {}))
watch(user, () => void read())
async function read() {
  const [pieces, records, results, all] = await Promise.all([
    scores.list(),
    practice.list(),
    drillResults.list(),
    collections.list(),
  ])
  kept.value = {
    pieces,
    records,
    results,
    collections: all,
    settings: tried.has('settings'),
    midi: midi.supported ? tried.has('midi') : undefined,
    signedIn: account && !!user.value,
  }
  groups.value = firstSteps(kept.value, firstStepsDone(preferences))
}
onMounted(async () => {
  await read().finally(() => emit('read'))
  await show()
})
// the group a message named (?steps=collections), brought into view, else
// the first with a basic step left
const route = useRoute()
const section = useTemplateRef('section')
async function show() {
  const asked = groups.value.find((g) => g.id === route.query.steps)?.id
  open.value = asked ?? groups.value.find((g) => left(g.basics))?.id
  if (!asked) return
  await nextTick()
  const list = document.getElementById(`steps-${asked}`)
  ;(list?.parentElement ?? section.value)?.scrollIntoView({ block: 'center' })
}
watch(
  () => route.query.steps,
  (asked) => asked && void show(),
)

// as in the navigation
const ICONS: Record<FirstStepGroup['id'], IconName> = {
  midi: 'keyboard-music',
  scores: 'library-big',
  exercises: 'target',
  collections: 'bookmark',
  settings: 'sliders-horizontal',
  account: 'user-round',
}

const basics = computed(() => groups.value.flatMap((g) => g.basics))
const optional = computed(() => groups.value.flatMap((g) => g.optional))
const learning = computed(() => left(basics.value))
// a section of its own, open for all to see, until a keyboard is connected
const midiStep = computed(
  () => learning.value && optional.value.find((s) => s.id === 'midi' && !s.done),
)
const folded = computed(() => groups.value.filter((g) => g.id !== 'midi'))
const counted = computed(() => (learning.value ? basics.value : optional.value))
const doneOf = (steps: FirstStep[]) =>
  `${steps.filter((s) => s.done).length} of ${steps.length}`

// where a step is done: a score to play is the one being learned, else the
// newest; a collection to fill is the first one
const PLAYED = ['play', 'practise-10', 'practise-30', 'practise-60', 'week']
const here = (id: string) => id === 'sign-in'
function place(id: string): RouteLocationRaw {
  const { pieces, collections: all } = kept.value!
  if (PLAYED.includes(id) && pieces.length) {
    const piece =
      pieces.find((p) => p.stage === 'learning') ??
      [...pieces].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]!
    return { name: 'practice-piece', params: { piece: piece.id } }
  }
  const group = groups.value.find((g) =>
    [...g.basics, ...g.optional].some((s) => s.id === id),
  )!.id
  if (id === 'shared') return { name: 'shared' }
  if (id === 'midi') return { name: 'settings', hash: '#midi-keyboard' }
  if (group === 'settings') return { name: 'settings' }
  if (group === 'exercises') return { name: 'exercises' }
  if (group === 'scores') return { name: 'library' }
  return id !== 'collection' && all.length
    ? { name: 'collection', params: { collection: all[0]!.id } }
    : { name: 'collections' }
}
</script>

<template>
  <section
    ref="section"
    v-if="learning || left(optional)"
    aria-labelledby="first-steps-title"
    class="mt-[26px]"
  >
    <div class="flex items-baseline gap-2.5">
      <h2 id="first-steps-title" class="text-section">
        {{ learning ? 'First steps' : 'Next challenges' }}
      </h2>
      <span class="text-meta font-medium text-ink-2"
        >{{ doneOf(counted) }} done</span
      >
      <button
        type="button"
        :aria-label="`${shown ? 'Hide' : 'Show'} ${learning ? 'first steps' : 'next challenges'}`"
        :aria-expanded="shown"
        class="relative ml-auto rounded-control text-control font-medium text-ink-2 pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:-inset-y-3.5 pointer-fine:hover:text-ink"
        @click="shown = !shown"
      >
        {{ shown ? 'Hide' : 'Show' }}
      </button>
    </div>
    <Panel v-if="shown" class="mt-3 divide-y divide-hair overflow-hidden px-0 py-0">
      <div
        v-for="g in learning ? folded : [{ id: 'next', name: '' }]"
        :key="g.id"
      >
        <h3 v-if="learning">
          <button
            type="button"
            :aria-expanded="open === g.id"
            :aria-controls="`steps-${g.id}`"
            class="flex min-h-14 w-full items-center gap-3 px-[18px] text-left focus-visible:-outline-offset-2 pointer-fine:hover:bg-card-hover"
            @click="open = open === g.id ? undefined : g.id"
          >
            <span class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent">
              <Icon :name="ICONS[(g as FirstStepGroup).id]" :size="18" />
            </span>
            <span class="flex-1 text-body font-semibold text-ink">{{
              g.name
            }}</span>
            <span class="text-meta font-medium text-ink-2">{{
              (g as FirstStepGroup).basics.length
                ? doneOf((g as FirstStepGroup).basics)
                : 'Optional'
            }}</span>
            <Icon
              name="chevron-down"
              :size="18"
              :class="[
                'text-ink-2 transition-transform duration-200',
                open === g.id && 'rotate-180',
              ]"
            />
          </button>
        </h3>
        <div
          v-if="!learning || open === g.id"
          :id="`steps-${g.id}`"
          :class="learning ? 'pb-2.5' : 'py-2.5'"
        >
          <template
            v-for="(steps, i) in learning
              ? [(g as FirstStepGroup).basics, (g as FirstStepGroup).optional]
              : [optional]"
            :key="i"
          >
            <p
              v-if="i && steps.length && (g as FirstStepGroup).basics.length"
              class="flex items-center gap-3 px-[18px] pt-2 pb-0.5 text-meta font-semibold text-ink-2 after:h-px after:flex-1 after:bg-hair"
            >
              Optional
            </p>
            <ul
              v-if="steps.length"
              :aria-label="i || !learning ? 'Optional steps' : 'Steps'">
              <li v-for="(s, n) in steps" :key="s.id">
                <component
                  :is="s.done || s.first ? 'div' : here(s.id) ? 'button' : RouterLink"
                  :to="s.done || s.first || here(s.id) ? undefined : place(s.id)"
                  :type="!s.done && here(s.id) ? 'button' : undefined"
                  v-on="!s.done && here(s.id) ? { click: () => emit('signIn') } : {}"
                  :class="[
                    'flex min-h-11 w-full items-center gap-3 px-[18px] text-left text-body font-medium',
                    s.done || s.first
                      ? 'text-ink-2'
                      : 'text-ink focus-visible:-outline-offset-2 pointer-fine:hover:bg-card-hover',
                  ]"
                >
                  <span
                    :class="[
                      'grid size-[22px] shrink-0 place-items-center rounded-full',
                      s.done
                        ? 'bg-accent text-on-accent'
                        : 'border-[1.5px] border-hair-strong',
                      s.first && 'opacity-40',
                    ]"
                  >
                    <Icon
                      v-if="s.done"
                      name="check"
                      :size="13"
                      :stroke-width="3"
                    />
                  </span>
                  <span :class="['flex-1', s.first && 'opacity-40']"
                    >{{ s.label
                    }}<span v-if="s.done" class="sr-only">, done</span></span
                  >
                  <!-- the steps after it wait for the same: said once -->
                  <span
                    v-if="s.first"
                    :class="
                      s.first === steps[n - 1]?.first ? 'sr-only' : 'text-meta'
                    "
                    >{{ s.first }}</span
                  >
                  <template v-else-if="!s.done">
                    <template v-if="s.count">
                      <span
                        class="text-meta whitespace-nowrap text-ink-2 tabular-nums"
                        >{{ s.count.now }} of {{ s.count.of }}
                        {{ s.count.unit }}</span
                      >
                      <span
                        aria-hidden="true"
                        class="hidden h-1 w-[88px] overflow-hidden rounded-full bg-track @rail/shell:block"
                      >
                        <span
                          class="block h-full rounded-full bg-accent"
                          :style="{
                            width: `${(s.count.now / s.count.of) * 100}%`,
                          }"
                        />
                      </span>
                    </template>
                    <Icon
                      name="chevron-right"
                      :size="16"
                      class="shrink-0 text-ink-2"
                    />
                  </template>
                </component>
              </li>
            </ul>
          </template>
        </div>
      </div>
      <RouterLink
        v-if="midiStep"
        :to="place('midi')"
        class="flex items-center gap-3 px-[18px] py-3 focus-visible:-outline-offset-2 pointer-fine:hover:bg-card-hover"
      >
        <span class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent">
          <Icon :name="ICONS.midi" :size="18" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-body font-semibold text-ink">{{ midiStep.label }}</span>
          <span class="block text-meta text-ink-2"
            >Answer drills and practise scores on your own keys.</span
          >
        </span>
        <span class="text-meta font-medium text-ink-2">Optional</span>
        <Icon name="chevron-right" :size="16" class="shrink-0 text-ink-2" />
      </RouterLink>
    </Panel>
  </section>
</template>
