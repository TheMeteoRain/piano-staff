import { Application } from '@nativescript/core'

// kept, as a link that opens the running app replaces what it was launched with
let extras: android.os.Bundle | null | undefined

/** A number the app was launched with (Maestro's launchApp arguments), in
 * DEVELOPMENT_TOOLS builds on Android only: tests fix a drill's questions
 * (and a deck of flash cards) with `seed`, shorten a round or deck with
 * `length`, give each question
 * `seconds` and keep Practice's controls up for `controls` seconds and the message with
 * Undo for `toast` seconds; `backend` is the port of a backend on the
 * tests' machine; `steps` 0 leaves out what First steps says. */
export function launchNumber(name: string): number | undefined {
  if (!__DEVELOPMENT_TOOLS__ || !__ANDROID__) return undefined
  extras ??= Application.android.startActivity?.getIntent()?.getExtras()
  const value = extras?.get(name)
  return value == null ? undefined : Number(String(value))
}
