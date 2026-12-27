<script setup lang="ts">
// The library before the first import (DESIGN.md, Every way in), as on the
// web phone: the ways to bring in or write a score that this app has, a card each. The
// cards only say what is possible; the header's + does all of it, now as
// later.
import { Icon, type IconName } from '@/shared/ui/icon'

const props = defineProps<{
  /** photos and PDFs can be read here */
  photos: boolean
}>()

interface Way {
  icon: IconName
  name: string
  line: string
  /** needs a photo reader */
  photos?: boolean
  /** not an import: a neutral icon tile */
  plain?: boolean
}
const ALL_WAYS: Way[] = [
  {
    icon: 'file-text',
    name: 'MusicXML or .mxl file',
    line: 'From any notation app: look for Export, then MusicXML.',
  },
  {
    icon: 'image',
    name: 'Photos of printed music',
    line: 'Take or choose photos; Maestro transcribes them.',
    photos: true,
  },
  {
    icon: 'file',
    name: 'A PDF',
    line: 'Printed music, page by page.',
    photos: true,
  },
  {
    icon: 'pencil',
    name: 'Write a new score',
    line: 'Start from an empty page in the editor.',
    plain: true,
  },
]
const WAYS = ALL_WAYS.filter((way) => props.photos || !way.photos)
</script>

<template>
  <StackLayout>
    <Label
      text="Start building your library"
      textWrap="true"
      class="first-import-title"
    />
    <GridLayout
      v-for="way in WAYS"
      :key="way.name"
      columns="40, *"
      class="first-import-way"
      accessible="true"
      :accessibilityLabel="`${way.name}. ${way.line}`"
    >
      <GridLayout col="0" :class="['first-import-tile', { plain: way.plain }]">
        <Icon :name="way.icon" :size="18" class="first-import-glyph" />
      </GridLayout>
      <StackLayout col="1" class="first-import-text">
        <Label :text="way.name" class="first-import-name" />
        <Label :text="way.line" textWrap="true" class="first-import-about" />
      </StackLayout>
    </GridLayout>
  </StackLayout>
</template>

<style>
.first-import-title {
  font-family: Figtree-Bold;
  font-size: 22;
  letter-spacing: -0.02;
  color: var(--ink);
}
.first-import-way {
  min-height: 64;
  margin-top: 10;
  padding: 10 14;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.first-import-tile {
  width: 40;
  height: 40;
  border-radius: 8;
  background-color: var(--accent-soft);
  vertical-align: center;
}
.first-import-tile.plain {
  background-color: var(--thumb);
}
.first-import-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.first-import-tile.plain .first-import-glyph {
  color: var(--ink-2);
}
.first-import-text {
  margin: 0 12;
  vertical-align: center;
}
.first-import-name {
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.first-import-about {
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
</style>
