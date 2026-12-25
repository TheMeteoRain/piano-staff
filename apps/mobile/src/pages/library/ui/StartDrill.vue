<script setup lang="ts">
// Under the empty library, as on the web phone: the drills, which work
// without any import, as 60pt rows in one panel. Note reading opens
// Exercises (the learner picks a clef there); the others start their drill.
// Each tile's small glyph (a note, a key signature's lines, a chord's
// noteheads) is drawn from views in an 18pt box.
import { activeTab, openPage } from '@/shared/lib/navigation'
import { Icon } from '@/shared/ui/icon'

const DRILLS = [
  { name: 'Note reading', about: 'Treble, bass or both staves', glyph: 'note' },
  {
    name: 'Key signatures',
    about: 'Name keys from sharps and flats',
    glyph: 'keys',
    drill: 'keys-mixed',
  },
  {
    name: 'Chords',
    about: 'Name and play triads',
    glyph: 'chord',
    drill: 'chords-triads',
  },
] as const

function start(drill?: string) {
  activeTab.value = 'exercises'
  if (!drill) return
  openPage('game', 'exercises', { props: { drill }, passing: true })
}
</script>

<template>
  <StackLayout>
    <Label text="Or start a drill" class="start-drill-title" />
    <StackLayout class="start-drill-list" accessibilityLabel="Drills">
      <GridLayout
        v-for="(d, i) in DRILLS"
        :key="d.name"
        columns="36, *, auto"
        :class="['start-drill-row', { 'start-drill-divider': i > 0 }]"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="`${d.name}, ${d.about}`"
        @tap="start('drill' in d ? d.drill : undefined)"
      >
        <GridLayout col="0" class="start-drill-tile">
          <AbsoluteLayout width="18" height="18" class="start-drill-glyph">
            <template v-if="d.glyph === 'note'">
              <StackLayout left="3.9" top="11" width="5.2" height="4" class="sd-head" />
              <StackLayout left="8.1" top="3.5" width="1.8" height="9.5" class="sd-ink" />
              <StackLayout left="8.6" top="4.4" width="5" height="1.8" rotate="38" class="sd-ink" />
            </template>
            <template v-else-if="d.glyph === 'keys'">
              <StackLayout
                v-for="y in [5.4, 8.4, 11.4]"
                :key="y"
                left="3"
                :top="y"
                width="12"
                height="1.2"
                class="sd-ink"
              />
              <StackLayout left="6.6" top="4" width="1.8" height="10" class="sd-ink" />
              <StackLayout left="9.6" top="4" width="1.8" height="10" class="sd-ink" />
            </template>
            <template v-else>
              <StackLayout
                v-for="y in [2.6, 7.1, 11.6]"
                :key="y"
                left="6.6"
                :top="y"
                width="4.8"
                height="3.8"
                class="sd-head"
              />
            </template>
          </AbsoluteLayout>
        </GridLayout>
        <StackLayout col="1" class="start-drill-text">
          <Label :text="d.name" class="start-drill-name" />
          <Label :text="d.about" class="start-drill-about" />
        </StackLayout>
        <Icon col="2" name="chevron-right" :size="18" class="start-drill-chevron" />
      </GridLayout>
    </StackLayout>
  </StackLayout>
</template>

<style>
.start-drill-title {
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
}
.start-drill-list {
  margin-top: 10;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.start-drill-row {
  height: 60;
  padding: 0 14;
}
.start-drill-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.start-drill-tile {
  width: 36;
  height: 36;
  border-radius: 8;
  background-color: var(--accent-soft);
  vertical-align: center;
}
.start-drill-glyph {
  horizontal-align: center;
  vertical-align: center;
}
.sd-ink {
  border-radius: 1;
  background-color: var(--accent);
}
.sd-head {
  border-radius: 50%;
  background-color: var(--accent);
}
.start-drill-text {
  margin: 0 12;
  vertical-align: center;
}
.start-drill-name {
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.start-drill-about {
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
.start-drill-chevron {
  vertical-align: center;
  color: var(--ink-2);
}
</style>
