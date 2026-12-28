import { describe, expect, it } from 'vitest'
import { NoMusicFound } from '@piano-staff/core'
import { FAKE_READING_MUSICXML, fakePhotoReader, photoReaderContract } from '../src'

photoReaderContract('fakePhotoReader', () => ({
  reader: fakePhotoReader({ signedIn: false }),
  music: new Blob(['photo']),
  blank: new Blob([]),
}))

describe('fakePhotoReader', () => {
  it('stays signed out when the sign-in page can’t be reached', async () => {
    const reader = fakePhotoReader({ signedIn: false, offline: true })
    await expect(reader.signIn()).rejects.toThrowErrorMatchingInlineSnapshot(`[Error: The sign-in page can’t be reached]`)
    expect(reader.signedIn()).toBe(false)
  })

  it('reports the checks it is given, call by call', async () => {
    const reader = fakePhotoReader({
      checks: [
        { lines: [], warning: 'blurry' },
        { lines: [], warning: 'cut-off' },
      ],
    })
    const photo = new Blob(['photo'])
    expect((await reader.check(photo)).warning).toBe('blurry')
    expect((await reader.check(photo)).warning).toBe('cut-off')
    expect((await reader.check(photo)).warning).toBe('cut-off')
  })

  it('reads a canned piece with a repeated line and an unsure one', async () => {
    const reading = await fakePhotoReader().read(8, [new Blob(['a']), new Blob(['b'])], () => {})
    expect(reading.musicxml).toBe(FAKE_READING_MUSICXML)
    expect(reading.repeated).toBe(1)
    expect(reading.lines.some((l) => (l.confidence ?? 1) < 0.5)).toBe(true)
  })

  it('reports each line as it finishes, and takes finished lines back without reading them again', async () => {
    const photos = [new Blob(['a']), new Blob(['b'])]
    const reader = fakePhotoReader()
    const finished: number[] = []
    await reader.read(8, photos, (p) => p.finished && finished.push(p.finished.line))
    expect(finished).toEqual([1, 2, 3, 4])
    const again: number[] = []
    const lines: number[] = []
    await reader.read(
      8,
      photos,
      (p) => {
        if (p.finished) again.push(p.finished.line)
        if (p.step === 'notes' && p.line) lines.push(p.line)
      },
      undefined,
      [1, 2].map((line) => ({ line, tokens: [], confidence: 0.9 })),
    )
    expect(again).toEqual([3, 4])
    expect(Math.min(...lines)).toBe(3)
    expect(reader.reads[1]!.finished).toEqual([1, 2])
  })

  it('rejects with NoMusicFound when told to', async () => {
    const reader = fakePhotoReader({ reading: 'no-music' })
    await expect(reader.read(8, [new Blob(['a'])], () => {})).rejects.toBeInstanceOf(NoMusicFound)
  })

  it('has a bar that does not add up', () => {
    const bar4 = /<measure number="4">[\s\S]*?<\/measure>/.exec(FAKE_READING_MUSICXML)![0]
    const treble = bar4.split('<backup>')[0]!
    expect(treble.match(/<duration>1<\/duration>/g)).toHaveLength(3)
  })
})
