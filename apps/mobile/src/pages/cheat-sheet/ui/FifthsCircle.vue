<script setup lang="ts">
// The circle of fifths, drawn as on the web: majors on the outer ring,
// their relative minors inside, clockwise from C at the top, each major's
// accidentals outside the ring and the second names of B, F♯ and D♭ inside
// their labels. The selected slice is accent. A tap picks a slice by its
// angle (the key, over its full 30°) and distance (the ring). Drawn on an
// Android canvas in the web circle's 400-unit box, in the theme's colours.
import { watch } from 'nativescript-vue'
import {
  Utils,
  type CreateViewEventData,
  type TapGestureEventData,
  type View,
} from '@nativescript/core'
import {
  CIRCLE,
  circleAccidentals,
  circleSecondName,
  type Quality,
} from '@piano-staff/core'
import { useNotationPaper } from '@/shared/lib/notation-paper'

const props = defineProps<{ index: number; quality: Quality }>()
const emit = defineEmits<{ pick: [index: number, quality: Quality] }>()

const VIEW = 400
const C = VIEW / 2
const OUTER = 180
const SPLIT = 120
const HOLE = 52

function pt(r: number, i: number, off = 0) {
  const rad = ((i * 30 + off - 90) * Math.PI) / 180
  return { x: C + r * Math.cos(rad), y: C + r * Math.sin(rad) }
}
const slices = CIRCLE.major.map((major, i) => {
  const second = circleSecondName(major.key)
  return {
    major: major.label,
    minor: CIRCLE.minor[i]!.label,
    majorAt: pt(second ? 156 : 150, i),
    second: second && { text: second, at: pt(136, i) },
    minorAt: pt((HOLE + SPLIT) / 2, i),
    accidentals: { text: circleAccidentals(major.key), at: pt(193, i) },
  }
})

let host: View | undefined
let canvasView: android.view.View | undefined

/** A theme colour by its token, following `var()` to its value. */
function colour(name: string, alpha = 1) {
  let value = host?.style.getCssVariable(name) ?? ''
  for (let i = 0; i < 4 && value.startsWith('var('); i++)
    value = host?.style.getCssVariable(value.slice(4, -1).trim()) ?? ''
  const c = android.graphics.Color.parseColor(value || '#000000')
  return android.graphics.Color.argb(
    Math.round(android.graphics.Color.alpha(c) * alpha),
    android.graphics.Color.red(c),
    android.graphics.Color.green(c),
    android.graphics.Color.blue(c),
  )
}

const fonts: Record<string, android.graphics.Typeface> = {}
function font(name: string) {
  fonts[name] ??= android.graphics.Typeface.createFromAsset(
    Utils.android.getApplicationContext().getAssets(),
    `app/fonts/${name}.ttf`,
  )
  return fonts[name]!
}

function draw(canvas: android.graphics.Canvas, w: number) {
  const unit = w / VIEW
  canvas.scale(unit, unit)
  const fill = new android.graphics.Paint(
    android.graphics.Paint.ANTI_ALIAS_FLAG,
  )
  const edge = new android.graphics.Paint(
    android.graphics.Paint.ANTI_ALIAS_FLAG,
  )
  edge.setStyle(android.graphics.Paint.Style.STROKE)
  edge.setStrokeWidth(2.5)
  edge.setColor(colour('--card'))
  const accent = colour('--accent')
  const soft = colour('--accent-soft')
  const faint = colour('--accent', 0.16)
  const rect = (r: number) =>
    new android.graphics.RectF(C - r, C - r, C + r, C + r)
  const sector = (ri: number, ro: number, i: number) => {
    const start = i * 30 - 15 - 90
    const path = new android.graphics.Path()
    path.arcTo(rect(ro), start, 30, true)
    path.arcTo(rect(ri), start + 30, -30)
    path.close()
    return path
  }
  for (let i = 0; i < 12; i++) {
    for (const q of ['major', 'minor'] as Quality[]) {
      const on = props.index === i && props.quality === q
      const path =
        q === 'major' ? sector(SPLIT, OUTER, i) : sector(HOLE, SPLIT, i)
      fill.setColor(on ? accent : q === 'major' ? soft : faint)
      canvas.drawPath(path, fill)
      canvas.drawPath(path, edge)
    }
  }
  const text = new android.graphics.Paint(
    android.graphics.Paint.ANTI_ALIAS_FLAG,
  )
  text.setTextAlign(android.graphics.Paint.Align.CENTER)
  const write = (
    s: string,
    at: { x: number; y: number },
    size: number,
    face: string,
    color: number,
  ) => {
    text.setTextSize(size)
    text.setTypeface(font(face))
    text.setColor(color)
    // centred on its point, as dominant-baseline: central
    const m = text.getFontMetrics()
    canvas.drawText(s, at.x, at.y - (m.ascent + m.descent) / 2, text)
  }
  const ink = colour('--ink')
  const ink2 = colour('--ink-2')
  const onAccent = colour('--on-accent')
  slices.forEach((s, i) => {
    const major = props.index === i && props.quality === 'major'
    const minor = props.index === i && props.quality === 'minor'
    write(s.major, s.majorAt, 16, 'Figtree-Bold', major ? onAccent : ink)
    if (s.second)
      write(
        s.second.text,
        s.second.at,
        11,
        'Figtree-Medium',
        major ? onAccent : ink2,
      )
    write(s.minor, s.minorAt, 13, 'Figtree-SemiBold', minor ? onAccent : ink2)
    write(s.accidentals.text, s.accidentals.at, 11, 'Figtree-SemiBold', ink2)
  })
}

function create(e: CreateViewEventData) {
  host = e.object as View
  // NativeScript's runtime subclassing; the typings leave `extend` out
  const Base = android.view.View as unknown as {
    extend(
      methods: object,
    ): new (context: android.content.Context) => android.view.View
  }
  const Canvas = Base.extend({
    onDraw(this: android.view.View, canvas: android.graphics.Canvas) {
      draw(canvas, this.getWidth())
    },
  })
  canvasView = new Canvas(e.context)
  e.view = canvasView
}
const redraw = () => canvasView?.invalidate()
watch(() => [props.index, props.quality], redraw)
const { themeDark } = useNotationPaper()
// the colours change with the theme
watch(themeDark, () => setTimeout(redraw))

function tap(e: TapGestureEventData) {
  const size = (e.object as View).getActualSize().width
  const x = (e.getX() / size) * VIEW - C
  const y = (e.getY() / size) * VIEW - C
  const r = Math.hypot(x, y)
  if (r < HOLE || r > OUTER) return // the hole or outside the rings
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 90 + 360) % 360
  emit('pick', Math.round(deg / 30) % 12, r < SPLIT ? 'minor' : 'major')
}
</script>

<template>
  <Placeholder
    accessible="true"
    accessibilityLabel="Circle of fifths"
    @creatingView="create"
    @tap="tap"
  />
</template>
