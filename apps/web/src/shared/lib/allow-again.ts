import { inApp } from './install-prompt'

/** What to do after a permission was refused: a browser that remembers a no
 * never shows its question again, whatever the app does. */
export const allowAgain = (what: string) =>
  `If the browser doesn’t ask, it remembers an earlier no. Allow ${what} in the site settings, ${
    inApp.value ? 'in this window’s ⋮ menu' : 'behind the icon beside the address'
  }, then try again.`
