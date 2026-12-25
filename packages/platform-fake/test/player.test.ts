import { describe, expect, it } from 'vitest'
import type { PlaybackScore } from '@piano-staff/core'
import { fakePlayer } from '../src'

const score: PlaybackScore = {
  notes: [],
  measures: [],
  beats: [],
  durationMs: 10_000,
}

describe('fakePlayer', () => {
  it('wraps inside a loop and follows the tempo', async () => {
    const player = fakePlayer()
    await player.load(score)
    player.setLoop({ startMs: 2000, endMs: 4000 })
    player.setTempo(0.5)
    player.play(3000)
    player.advance(1000) // half speed: 500 ms of score
    expect(player.position()).toBe(3500)
    player.advance(2000) // 1000 ms of score: past the loop end, back to 2500
    expect(player.position()).toBe(2500)
  })

  it('stops at the end of the score', async () => {
    const player = fakePlayer()
    await player.load(score)
    player.play(9500)
    player.advance(1000)
    expect(player.playing()).toBe(false)
  })
})
