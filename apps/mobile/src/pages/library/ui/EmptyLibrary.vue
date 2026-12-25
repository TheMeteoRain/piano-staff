<script setup lang="ts">
// The library before the first import (DESIGN.md, Every way in), as the web
// phone's option rows: each way to bring in a piece the phone app has, a
// MusicXML file, photos of printed music and a PDF. Writing a new piece
// needs the editor, which the phone app doesn't have.
import { Icon, type IconName } from '@/shared/ui/icon'

const props = defineProps<{
  /** photos and PDFs can be read here */
  photos: boolean
}>()
const emit = defineEmits<{ file: []; photos: []; pdf: [] }>()

const ALL_WAYS: { icon: IconName; name: string; line: string; run: () => void }[] =
  [
    {
      icon: 'file',
      name: 'MusicXML or .mxl file',
      line: 'From any notation app: look for Export, then MusicXML.',
      run: () => emit('file'),
    },
    {
      icon: 'image',
      name: 'Photos of printed music',
      line: 'Take or choose photos; Maestro transcribes them.',
      run: () => emit('photos'),
    },
    {
      icon: 'file-text',
      name: 'A PDF',
      line: 'Printed music, page by page.',
      run: () => emit('pdf'),
    },
  ]
const WAYS = props.photos ? ALL_WAYS : ALL_WAYS.slice(0, 1)
</script>

<template>
  <StackLayout>
    <Label
      text="Import a piece you’re learning"
      textWrap="true"
      class="first-import-title"
    />
    <Label
      text="It stays on this device. Choose one way in."
      textWrap="true"
      class="first-import-line"
    />
    <GridLayout
      v-for="way in WAYS"
      :key="way.name"
      columns="40, *, auto"
      class="first-import-way"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="way.name"
      @tap="way.run"
    >
      <GridLayout col="0" class="first-import-tile">
        <Icon :name="way.icon" :size="18" class="first-import-glyph" />
      </GridLayout>
      <StackLayout col="1" class="first-import-text">
        <Label :text="way.name" class="first-import-name" />
        <Label :text="way.line" textWrap="true" class="first-import-about" />
      </StackLayout>
      <Icon
        col="2"
        name="chevron-right"
        :size="16"
        class="first-import-chevron"
      />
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
.first-import-line {
  margin-top: 12;
  margin-bottom: 10;
  font-size: 15;
  color: var(--ink-2);
}
.first-import-way {
  min-height: 64;
  margin-top: 10;
  padding: 10 14;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.first-import-tile {
  width: 40;
  height: 40;
  border-radius: 8;
  background-color: var(--accent-soft);
  vertical-align: center;
}
.first-import-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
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
.first-import-chevron {
  vertical-align: center;
  color: var(--ink-2);
}
</style>
