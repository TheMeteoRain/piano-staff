<script lang="ts">
// notes' parts, shared with the ghost note on the music
export const HEAD = {
  black:
    'M0 -39c0 68 73 172 200 172c66 0 114 -37 114 -95c0 -84 -106 -171 -218 -171c-64 0 -96 30 -96 94z',
  half: 'M278 64c0 22 -17 39 -43 39c-12 0 -26 -3 -41 -10c-85 -43 -165 -94 -165 -156c5 -25 15 -32 49 -32c67 11 200 95 200 159zM0 -36c0 68 73 174 200 174c66 0 114 -39 114 -97c0 -84 -106 -173 -218 -173c-64 0 -96 32 -96 96z',
  whole:
    'M198 133c102 0 207 -45 207 -133c0 -92 -118 -133 -227 -133c-101 0 -178 46 -178 133c0 88 93 133 198 133zM293 -21c0 14 -3 29 -8 44c-7 20 -18 38 -33 54c-20 21 -43 31 -68 31l-20 -2c-15 -5 -27 -14 -36 -28c-4 -9 -6 -17 -8 -24s-3 -16 -3 -27c0 -15 3 -34 9 -57 s18 -41 34 -55c15 -15 36 -23 62 -23c4 0 10 1 18 2c19 5 32 15 40 30s13 34 13 55z',
}
export const FLAG = {
  eighth:
    'M179 -646c15 29 29 55 46 102c18 49 30 108 30 138c0 105 -80 173 -168 200c-18 5 -47 9 -87 16v190h22c8 0 33 -61 71 -95c4 -3 -2 3 61 -56c62 -58 122 -137 122 -241c0 -38 -13 -106 -35 -163c-20 -51 -43 -99 -66 -132c-6 -5 -10 -7 -13 -7s-5 2 -5 5l4 10 c1 3 14 25 18 33z',
  '16th':
    'M206 -748c32 48 49 100 49 149c0 89 -55 168 -168 203c-18 5 -47 9 -87 16v190v190h22c8 0 33 -61 71 -95c4 -3 -2 3 61 -56c62 -58 122 -137 122 -241c0 -32 -7 -65 -17 -96c11 -29 17 -60 17 -94c0 -71 -32 -148 -67 -190c-6 -5 -10 -7 -13 -7s-5 2 -5 5l4 10 c1 3 6 8 11 16zM248 -463c4 18 7 38 7 57c0 105 -80 173 -168 200c-11 3 -27 6 -47 9c9 -17 23 -61 53 -88c4 -3 -2 3 61 -56c36 -33 71 -74 94 -122z',
  '32nd':
    'M248 -463c4 18 7 38 7 57c0 105 -80 173 -168 200c-11 3 -27 6 -47 9c9 -17 23 -61 53 -88c4 -3 -2 3 61 -56c36 -33 71 -74 94 -122zM206 -748c32 48 49 100 49 149c0 89 -55 168 -168 203c-18 5 -47 9 -87 16v190v190v190h22c8 0 33 -61 71 -95c4 -3 -2 3 61 -56 c61 -57 122 -134 122 -235v-6c-1 -59 -10 -80 -19 -91c12 -30 19 -63 19 -99c0 -32 -7 -65 -17 -96c11 -29 17 -60 17 -94c0 -71 -32 -148 -67 -190c-6 -5 -10 -7 -13 -7s-5 2 -5 5l4 10c1 3 6 8 11 16zM247 -270c4 11 8 28 8 54c0 105 -80 173 -168 200c-11 3 -27 6 -47 9 c9 -17 23 -61 53 -88c4 -3 -2 3 61 -56c35 -33 70 -72 93 -119z',
}
// a stem reaches 3.5 staff spaces above its notehead
export const STEM = { x: 284, w: 30, h: 875 }
</script>

<script setup lang="ts">
// A note or symbol (the editor's input bar, the levels of Shared) drawn with Bravura's SMuFL glyphs (SIL OFL) as
// paths, as Verovio engraves them: notes from 32nd to whole (notehead, stem
// and flags), the augmentation dot, the quarter rest, a tie, and flat,
// natural and sharp. Every symbol shares one frame, 1000 font units to a
// notehead's height of four staff spaces, so they line up in a row.
import { computed } from 'vue'

export type MusicSymbol =
  | 'whole'
  | 'half'
  | 'quarter'
  | 'eighth'
  | '16th'
  | '32nd'
  | 'dot'
  | 'rest'
  | 'tie'
  | 'flat'
  | 'natural'
  | 'sharp'

const props = defineProps<{ symbol: MusicSymbol }>()

const OTHER = {
  rest: 'M107 292c-13 24 -30 49 -52 71c-1 1 0 2 0 3l-2 2c3 3 4 4 6 4c12 0 26 -7 40 -20s44 -40 89 -81c26 -24 28 -29 46 -47c4 -4 8 -9 10 -14c6 -8 8 -16 8 -27c0 -19 -12 -40 -36 -61c-28 -23 -49 -38 -61 -73c-4 -11 -7 -27 -10 -50c13 -43 34 -83 59 -121 c31 -47 59 -79 101 -129c-8 0 -26 7 -54 20l-62 29l-21 6l-23 1c-25 0 -45 -10 -60 -30l-4 -14l-1 -12c0 -33 20 -56 39 -78c8 -9 17 -18 26 -26c17 -15 27 -24 28 -30l-3 -3c-11 5 -19 10 -25 15c-9 3 -37 21 -45 26c-24 14 -45 32 -63 51c-19 21 -37 44 -37 71 c0 63 27 95 80 95c41 0 86 -18 136 -52c-19 26 -37 48 -55 66c-23 23 -48 44 -73 65c-28 23 -47 40 -58 53s-17 26 -18 39c75 64 113 125 113 183c0 27 -7 48 -18 68z',
  flat: 'M20 110c32 16 54 27 93 27c26 0 35 -3 54 -13c13 -7 24 -20 27 -38l4 -25c0 -28 -16 -57 -45 -89c-23 -25 -39 -44 -65 -68l-88 -79v644h20v-359zM90 106c-32 0 -48 -10 -70 -29v-194c31 31 54 59 71 84c21 32 32 59 32 84c0 9 1 16 1 20c0 14 -3 21 -11 30l-8 3z',
  natural:
    'M0 -188v539h18v-191l139 22v-533h-17v186zM18 -100l122 17v176l-122 -19v-174z',
  sharp:
    'M136 186v169h17v-164l44 14v-91l-44 -14v-165l44 12v-91l-44 -13v-155h-17v150l-76 -22v-155h-17v149l-43 -13v90l43 14v167l-43 -14v92l43 13v169h17v-163zM60 73v-167l76 22v168z',
}
// the frame every symbol is drawn in, in font units: noteheads sit on 0,
// a stem reaches 3.5 staff spaces above, the rest and accidentals centre on
// the staff's middle line
const TOP = -1000
const HEIGHT = 1200
const MIDDLE = -450

interface Shape {
  /** a glyph in font units (y up), or with `frame` a path in the frame's */
  d?: string
  frame?: boolean
  x?: number
  y?: number
  rect?: { x: number; y: number; w: number; h: number }
  circle?: { x: number; y: number; r: number }
}

const drawn = computed<{ width: number; shapes: Shape[] }>(() => {
  const s = props.symbol
  if (s === 'whole') return { width: 420, shapes: [{ d: HEAD.whole }] }
  if (s === 'half' || s === 'quarter')
    return {
      width: 330,
      shapes: [
        { d: s === 'half' ? HEAD.half : HEAD.black },
        { rect: { x: STEM.x, y: -STEM.h, w: STEM.w, h: STEM.h } },
      ],
    }
  if (s === 'eighth' || s === '16th' || s === '32nd')
    return {
      width: 560,
      shapes: [
        { d: HEAD.black },
        { rect: { x: STEM.x, y: -STEM.h, w: STEM.w, h: STEM.h } },
        { d: FLAG[s], x: STEM.x, y: -STEM.h },
      ],
    }
  if (s === 'dot')
    return { width: 120, shapes: [{ circle: { x: 60, y: MIDDLE, r: 55 } }] }
  if (s === 'tie')
    return {
      width: 600,
      shapes: [
        {
          d: "M0 -330C140 -110 460 -110 600 -330C460 -170 140 -170 0 -330Z",
          frame: true,
        },
      ],
    }
  const width = { rest: 270, flat: 200, natural: 160, sharp: 200 }[s]
  return { width, shapes: [{ d: OTHER[s], y: MIDDLE }] }
})
</script>

<template>
  <svg
    :viewBox="`0 ${TOP} ${drawn.width} ${HEIGHT}`"
    :width="(drawn.width / HEIGHT) * 30"
    height="30"
    aria-hidden="true"
    class="shrink-0 fill-current"
  >
    <template v-for="(shape, i) in drawn.shapes" :key="i">
      <rect
        v-if="shape.rect"
        :x="shape.rect.x"
        :y="shape.rect.y"
        :width="shape.rect.w"
        :height="shape.rect.h"
      />
      <circle
        v-else-if="shape.circle"
        :cx="shape.circle.x"
        :cy="shape.circle.y"
        :r="shape.circle.r"
      />
      <path
        v-else
        :d="shape.d"
        :transform="
          shape.frame
            ? undefined
            : `translate(${shape.x ?? 0}, ${shape.y ?? 0}) scale(1,-1)`
        "
      />
    </template>
  </svg>
</template>
