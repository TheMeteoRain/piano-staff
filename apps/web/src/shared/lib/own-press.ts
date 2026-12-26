/** For a popover whose own button toggles it (PopoverContent's
 * `interact-outside`): a press on that button is left to the button, or the
 * popover would close and the button open it again. */
export const ownPress =
  (button: () => HTMLElement | null | undefined) =>
  (e: CustomEvent<{ originalEvent: Event }>) => {
    if (button()?.contains(e.detail.originalEvent.target as Node))
      e.preventDefault()
  }
