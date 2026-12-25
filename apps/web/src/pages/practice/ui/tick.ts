// v-tick="value": the element ticks to a new value, rising in from below
// when the number grows and from above when it shrinks. A newer value cuts
// the running tick short, so a held key never queues them. An undefined value
// (on either side) changes quietly.
import type { Directive } from 'vue'

const TICK_MS = 180

export const vTick: Directive<HTMLElement, string | number | undefined> = {
  updated(el, { value, oldValue }) {
    if (value === oldValue || value === undefined || oldValue === undefined)
      return
    const down = parseFloat(String(value)) < parseFloat(String(oldValue))
    for (const running of el.getAnimations()) running.cancel()
    el.animate(
      {
        opacity: [0, 1],
        // transform, so it adds to the `translate` that places the element
        transform: [`translateY(${down ? '-0.4em' : '0.4em'})`, 'none'],
      },
      { duration: TICK_MS, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
  },
}
