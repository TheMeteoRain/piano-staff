import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useWaitShown } from './wait-shown'

describe('useWaitShown', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows nothing for a wait under 300ms', async () => {
    const waiting = ref(true)
    const shown = useWaitShown(() => waiting.value)
    vi.advanceTimersByTime(250)
    waiting.value = false
    await nextTick()
    vi.advanceTimersByTime(1000)
    expect(shown.value).toBe(false)
  })

  it('stays at least 500ms once shown', async () => {
    const waiting = ref(true)
    const shown = useWaitShown(() => waiting.value)
    vi.advanceTimersByTime(300)
    expect(shown.value).toBe(true)
    vi.advanceTimersByTime(100)
    waiting.value = false
    await nextTick()
    vi.advanceTimersByTime(399)
    expect(shown.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(shown.value).toBe(false)
  })

  it('stays shown when the wait comes back during its last 500ms', async () => {
    const waiting = ref(true)
    const shown = useWaitShown(() => waiting.value)
    vi.advanceTimersByTime(300)
    waiting.value = false
    await nextTick()
    vi.advanceTimersByTime(200)
    waiting.value = true
    await nextTick()
    vi.advanceTimersByTime(1000)
    expect(shown.value).toBe(true)
  })
})
