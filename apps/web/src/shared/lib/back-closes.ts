/** What is open over the page and closes with Escape: sheets, dialogs,
 * popovers and menus, but no toolbar or dialog that stays (`data-stays`). */
const OPEN = '[data-dismissable-layer][data-state="open"]:not([data-stays])'

/**
 * The browser's or the phone's Back closes what is open over the page, as
 * Escape does, and leaves the page only when nothing is. Call it before the
 * router is made: it keeps such a Back from the router and undoes it. The
 * router calls what it returns after each navigation.
 *
 * shortcut: Back on the page the app was opened on still leaves the app, as
 * the browser reports nothing then; CloseWatcher could catch it.
 */
export function backClosesFirst() {
  // the router numbers its history entries
  const place = () => (history.state as { position?: number } | null)?.position
  let here: number | undefined
  let undoing = false
  const remember = () => void (here = place())
  window.addEventListener('popstate', (event) => {
    if (undoing) {
      undoing = false
      event.stopImmediatePropagation()
      return
    }
    const to = place()
    if (here === undefined || to === undefined || to >= here) return remember()
    if (!document.querySelector(OPEN)) return remember()
    event.stopImmediatePropagation()
    undoing = true
    history.go(here - to)
    const target = document.activeElement ?? document.body
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    )
  })
  return remember
}
