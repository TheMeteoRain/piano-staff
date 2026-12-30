import {
  $showModal,
  onUnmounted,
  reactive,
  ref,
  useSlots,
  watch,
  type Component,
  type VNode,
} from 'nativescript-vue'
import {
  Application,
  Color,
  Utils,
  type Page,
  type ShowModalOptions,
  type ShownModallyData,
} from '@nativescript/core'

/** What a modal page reads from the component that opened it. */
export interface ModalState {
  open: boolean
  title?: string
  /** goes back to what was open before it */
  onBack?: () => void
  /** renders the opener's default slot inside the modal */
  content: () => VNode[] | undefined
}

// a sheet never opens over a field still being typed in: the field (the
// Library's search) loses focus and the keyboard goes first
function leaveField() {
  Utils.dismissSoftInput()
  const activity =
    Application.android?.foregroundActivity ?? Application.android?.startActivity
  const field = activity?.getCurrentFocus()
  if (!field) return
  // focus goes to the window itself: cleared alone, Android hands it back to
  // the first field it finds, which is the same one
  const root = activity!.getWindow().getDecorView()
  root.setFocusableInTouchMode(true)
  root.requestFocus()
  field.clearFocus()
}

/** How many sheets and dialogs are open. */
export const modalsOpen = ref(0)

// settles once the modal closed last has gone, so a sheet opened as another
// closes (a row that opens its own sheet) waits for it
let closed: Promise<unknown> = Promise.resolve()

/**
 * Shows `page` as a modal while the `open` prop is true and closes it when
 * `open` turns false. Closing it from inside (back button, scrim, close
 * button) emits `update:open` with false. The page gets a reactive
 * `state` prop and closes itself with `$closeModal` once `state.open` is false.
 * A modal opened while another closes shows once that one has gone.
 */
export function useModal(
  props: { open: boolean; title?: string; onBack?: () => void },
  emit: (event: 'update:open', open: boolean) => void,
  page: Component,
  options: Partial<ShowModalOptions>,
) {
  const slots = useSlots()
  const state = reactive<ModalState>({
    open: false,
    title: props.title,
    onBack: props.onBack,
    content: () => slots.default?.(),
  })
  watch(
    () => props.title,
    (title) => (state.title = title),
  )
  watch(
    () => props.onBack,
    (onBack) => (state.onBack = onBack),
  )
  let shown: Promise<unknown> = Promise.resolve()
  watch(
    () => props.open,
    (open) => {
      if (open && !state.open) {
        state.open = true
        modalsOpen.value++
        shown = closed
          .then(() => {
            leaveField()
            return $showModal(page, { ...options, props: { state } })
          })
          .then(() => {
            state.open = false
            if (props.open) emit('update:open', false)
          })
          .finally(() => modalsOpen.value--)
      } else if (!open && state.open) {
        state.open = false
        closed = shown
      }
    },
    { immediate: true },
  )
  onUnmounted(() => (state.open = false))
}

/**
 * Bind to a modal page's `shownModally`. The page takes its colour from its
 * content (a modal page's own CSS does not follow the dark theme), so it also
 * fills the status and navigation bar areas. On Android the modal's window
 * turns transparent, and a translucent page colour (a sheet's scrim) becomes
 * the window's dim instead: drawn by the page, the scrim was blended over the
 * last frame each time the window redrew (a text cursor blinking), and the
 * screen behind went dark.
 */
export function fillModalPage(e: ShownModallyData) {
  const page = e.object as Page
  const content = page.content
  const color = content?.style.backgroundColor
  const scrim = __ANDROID__ && color instanceof Color && color.a < 255
  if (content) {
    page.backgroundColor = scrim ? 'transparent' : color
    content.backgroundColor = 'transparent'
  }
  if (!__ANDROID__) return
  // shortcut: reaches into core's private _dialogFragment, as core gives a
  // full-screen modal an opaque white window; upgrade if core gains an option
  const fragment = (
    page as unknown as {
      _dialogFragment?: androidx.fragment.app.DialogFragment
    }
  )._dialogFragment
  const window = fragment?.getDialog()?.getWindow()
  // clears what it covers: Android takes the window for opaque and draws over
  // the last frame, so a sheet that got lower would leave its old edge above
  const clear = new android.graphics.drawable.ShapeDrawable(
    new android.graphics.drawable.shapes.RectShape(),
  )
  clear
    .getPaint()
    .setXfermode(
      new android.graphics.PorterDuffXfermode(
        android.graphics.PorterDuff.Mode.CLEAR,
      ),
    )
  window?.setBackgroundDrawable(clear)
  if (!scrim) return
  // shortcut: the dim is black at the scrim's opacity, not the scrim's own
  // ink tint; close at these opacities, upgrade if the tint shows
  window?.addFlags(android.view.WindowManager.LayoutParams.FLAG_DIM_BEHIND)
  window?.setDimAmount((color as Color).a / 255)
}
