import { describe, expect, it } from 'vitest'
import {
  rememberOutput,
  soundAdvice,
  soundDelayFrom,
  steadyOffset,
  tapOffset,
} from '../src'

describe('calibrating the sound delay', () => {
  it('counts a tap from the beat it belongs to', () => {
    expect([1600, 1820, 1550, 2100, -40].map((ms) => tapOffset(ms))).toEqual([
      0, 220, -50, 500, -40,
    ])
  })

  it('waits for taps that agree, and leaves out a stray one', () => {
    const taps = [195, 210, 205, 190, 200, 215, 198]
    expect(steadyOffset(taps)).toBeUndefined()
    expect(steadyOffset([...taps, 590])).toBe(202.5)
    // the first ones, while the learner finds the beat, are left behind
    expect(steadyOffset([500, -90, 20, ...taps, 204])).toBe(202)
    expect(
      steadyOffset([0, 300, 120, 420, 60, 250, 380, 180]),
    ).toBeUndefined()
  })

  it('takes the learner’s own habit out, within what can be set', () => {
    // taps 30 ms early at what is seen, so 170 at the sound is a delay of 200
    expect(soundDelayFrom(172, -30)).toBe(200)
    expect(soundDelayFrom(-20, 15)).toBe(0)
    expect(soundDelayFrom(580, -60)).toBe(500)
  })

  it('suggests calibrating until a delay was ever set', () => {
    const now = { reportedMs: 40 }
    expect(soundAdvice('', now, 0)).toBe('calibrate')
    expect(soundAdvice('', now, 120)).toBe('remember')
    expect(soundAdvice(rememberOutput('', now, 0), now, 0)).toBeUndefined()
    expect(soundAdvice('', {}, 0)).toBeUndefined()
  })

  it('knows an output by the delay the system reports for it', () => {
    const says = (reportedMs: number) => ({ reportedMs })
    const headphones = rememberOutput('', says(181.6), 200)
    expect(headphones).toBe('[{"reportedMs":182,"delayMs":200}]')
    expect(soundAdvice(headphones, says(165), 200)).toBeUndefined()
    // speakers never calibrated, then set to nothing
    expect(soundAdvice(headphones, says(38), 200)).toEqual({ changed: true })
    const both = rememberOutput(headphones, says(38), 0)
    expect(soundAdvice(both, says(45), 0)).toBeUndefined()
    // the headphones again, perhaps: their delay is offered
    expect(soundAdvice(both, says(190), 0)).toEqual({
      changed: true,
      delayMs: 200,
    })
  })

  it('knows an output by its name, and uses its delay', () => {
    // both report the same
    const headphones = { name: 'Headphones', reportedMs: 40 }
    const speakers = { name: 'Speakers', reportedMs: 40 }
    // calibrated before the names were allowed: it is given its name
    const unnamed = rememberOutput('', { reportedMs: 40 }, 200)
    expect(soundAdvice(unnamed, headphones, 200)).toBe('remember')
    const first = rememberOutput(unnamed, headphones, 200)
    expect(first).toBe('[{"name":"Headphones","reportedMs":40,"delayMs":200}]')
    expect(soundAdvice(first, speakers, 200)).toEqual({ changed: true })
    const both = rememberOutput(first, speakers, 0)
    expect(soundAdvice(both, headphones, 0)).toEqual({ use: 200 })
  })
})
