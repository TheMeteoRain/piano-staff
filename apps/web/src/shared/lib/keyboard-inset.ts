import { onBeforeUnmount, onMounted, ref } from 'vue'

/** How much of the layout viewport's bottom the on-screen keyboard covers,
 * in CSS pixels (0 while it is closed), from the VisualViewport. Fixed
 * content lifted by this much sits on top of the keyboard. */
export function useKeyboardInset() {
  const inset = ref(0)
  const viewport = window.visualViewport
  const update = () => {
    if (!viewport) return
    inset.value = Math.max(
      0,
      Math.round(window.innerHeight - viewport.height - viewport.offsetTop),
    )
  }
  onMounted(() => {
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    update()
  })
  onBeforeUnmount(() => {
    viewport?.removeEventListener('resize', update)
    viewport?.removeEventListener('scroll', update)
  })
  return inset
}
