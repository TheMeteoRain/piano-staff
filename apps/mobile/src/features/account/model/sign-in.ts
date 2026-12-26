// The sign-in sheet, one for the whole app: any page asks for it, and the
// shell shows it (ui/SignInSheet.vue).
import { ref } from 'nativescript-vue'

export type Way = 'sign-in' | 'register'

/** what was asked for, until the sheet takes it up */
export const asked = ref<Way>()
let settle: (() => void) | undefined

/** Shows the sheet; resolves once it has closed, signed in or not. */
export function signInHere(way: Way = 'sign-in'): Promise<void> {
  settle?.()
  asked.value = way
  return new Promise((resolve) => (settle = resolve))
}

export function closed() {
  settle?.()
  settle = undefined
}
