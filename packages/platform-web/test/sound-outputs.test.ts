import { describe, expect, it } from 'vitest'
import { outputInUse } from '../src/sound-outputs'

const output = (deviceId: string, groupId: string, label: string) => ({
  kind: 'audiooutput' as const,
  deviceId,
  groupId,
  label,
})
const own = [
  output('a1', 'g1', 'Headphones (WH-1000XM4)'),
  output('b2', 'g2', 'DELL U2720Q (NVIDIA)'),
]

describe('the sound output in use', () => {
  it('is named without the words the system puts before it', () => {
    const used = output('default', 'g1', 'Oletus - Headphones (WH-1000XM4)')
    expect(outputInUse([used, ...own])).toBe('Headphones (WH-1000XM4)')
    expect(
      outputInUse([output('default', 'g2', 'Default'), ...own]),
    ).toBe('DELL U2720Q (NVIDIA)')
  })

  it('is unknown without the permission, or where no default is told', () => {
    expect(outputInUse([output('', '', '')])).toBeUndefined()
    expect(outputInUse(own)).toBeUndefined()
  })
})
