import { StackLayout, Utils } from '@nativescript/core'
import { safeArea } from '../../lib/safe-area'

/** A pull this far down the sheet's height closes it when let go; less, but
 * faster than FLING (points a second), does too. */
const FAR = 0.3
const FLING = 800
const SETTLE_MS = 180

/** Whether something under the point (on the screen, in pixels) can still
 * scroll up: a pull there scrolls it instead of moving the sheet. */
function scrollsUp(view: android.view.View, x: number, y: number): boolean {
  if (!view.isShown()) return false
  const seen = new android.graphics.Rect()
  if (!view.getGlobalVisibleRect(seen) || !seen.contains(x, y)) return false
  if (view.canScrollVertically(-1)) return true
  if (!(view instanceof android.view.ViewGroup)) return false
  for (let i = 0; i < view.getChildCount(); i++)
    if (scrollsUp(view.getChildAt(i), x, y)) return true
  return false
}

interface Pull {
  /** where the finger went down, then where the pull began */
  x: number
  y: number
  pulling: boolean
  speed?: android.view.VelocityTracker
}

/** Takes the finger over once it moves down, not sideways, past the system's
 * slop; true while it pulls. */
function takes(
  sheet: android.view.View,
  pull: Pull,
  e: android.view.MotionEvent,
): boolean {
  const [x, y] = [e.getRawX(), e.getRawY()]
  const action = e.getActionMasked()
  if (action === android.view.MotionEvent.ACTION_DOWN)
    Object.assign(pull, { x, y, pulling: false })
  else if (action === android.view.MotionEvent.ACTION_MOVE && !pull.pulling) {
    const down = y - pull.y
    const slop = android.view.ViewConfiguration.get(
      sheet.getContext(),
    ).getScaledTouchSlop()
    if (
      down > slop &&
      down > 1.5 * Math.abs(x - pull.x) &&
      !scrollsUp(sheet, Math.round(pull.x), Math.round(pull.y))
    ) {
      Object.assign(pull, { y, pulling: true })
      sheet.animate().cancel()
      pull.speed = android.view.VelocityTracker.obtain()
    }
  }
  return pull.pulling
}

/** Moves the sheet with the finger; let go, it closes or springs back. */
function follow(
  sheet: android.view.View,
  pull: Pull,
  e: android.view.MotionEvent,
  closed: () => void,
) {
  const { ACTION_MOVE, ACTION_UP, ACTION_CANCEL } = android.view.MotionEvent
  const down = Math.max(0, e.getRawY() - pull.y)
  // measured on the screen, as the sheet moves under the finger
  const onScreen = android.view.MotionEvent.obtain(e)
  onScreen.setLocation(e.getRawX(), e.getRawY())
  pull.speed!.addMovement(onScreen)
  onScreen.recycle()
  const action = e.getActionMasked()
  if (action === ACTION_MOVE) sheet.setTranslationY(down)
  if (action !== ACTION_UP && action !== ACTION_CANCEL) return
  pull.speed!.computeCurrentVelocity(1000)
  const fling = pull.speed!.getYVelocity()
  pull.speed!.recycle()
  pull.pulling = false
  const closes =
    action === ACTION_UP &&
    (down > FAR * sheet.getHeight() ||
      fling > Utils.layout.toDevicePixels(FLING))
  const settle = sheet
    .animate()
    .translationY(closes ? sheet.getHeight() : 0)
    .setDuration(SETTLE_MS)
    .setInterpolator(new android.view.animation.DecelerateInterpolator())
  if (closes) settle.withEndAction(new java.lang.Runnable({ run: closed }))
  settle.start()
}

type SheetLayout = android.view.View & {
  pull: Pull
  closed: () => void
  super: { onMeasure(width: number, height: number): void }
}
let Layout:
  (new (context: android.content.Context) => android.view.View) | undefined
/** Android's layout for the sheet, which limits its height and sees a
 * touch before what is in it.
 * One class for all sheets (the runtime keeps the first it is given), so what
 * belongs to one sheet is on that sheet. */
function sheetLayout(context: android.content.Context, closed: () => void) {
  Layout ??= (
    org.nativescript.widgets.StackLayout as unknown as {
      extend: (methods: object) => NonNullable<typeof Layout>
    }
  ).extend({
    // as tall as what is in it, up to the status bar: only then is the height
    // passed on, for a ScrollView to fit in
    onMeasure(width: number, height: number) {
      const sheet = this as unknown as SheetLayout
      sheet.super.onMeasure(width, height)
      const most =
        sheet.getResources().getDisplayMetrics().heightPixels -
        Utils.layout.toDevicePixels(safeArea().top)
      if (sheet.getMeasuredHeight() <= most) return
      const Spec = android.view.View.MeasureSpec
      sheet.super.onMeasure(width, Spec.makeMeasureSpec(most, Spec.AT_MOST))
    },
    onInterceptTouchEvent(e: android.view.MotionEvent) {
      const sheet = this as unknown as SheetLayout
      return takes(sheet, sheet.pull, e)
    },
    onTouchEvent(e: android.view.MotionEvent) {
      const sheet = this as unknown as SheetLayout
      if (takes(sheet, sheet.pull, e))
        follow(sheet, sheet.pull, e, sheet.closed)
      return true
    },
  })
  return Object.assign(new Layout(context), {
    pull: { x: 0, y: 0, pulling: false },
    closed,
  })
}

/** The body of a bottom sheet: on Android it follows a finger pulling it
 * down, from anywhere on it, and says `pulledAway` once it is off the screen. */
export class SheetView extends StackLayout {
  createNativeView() {
    if (!__ANDROID__) return super.createNativeView()
    return sheetLayout(this._context, () =>
      this.notify({ eventName: 'pulledAway', object: this }),
    )
  }
}

/** Keeps the finger with the view it touched, which drags by itself, so the
 * sheet around it stays put: for that view's `touch`. */
export function holdSheet(e: { action: string; object: unknown }) {
  if (!__ANDROID__ || e.action !== 'down') return
  const view = (e.object as SheetView).nativeViewProtected as android.view.View
  view.getParent()?.requestDisallowInterceptTouchEvent(true)
}
