import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it('keeps a type size next to a text colour', () => {
    expect(cn('text-body text-ink-2')).toBe('text-body text-ink-2')
  })

  it('lets a later type size replace an earlier one', () => {
    expect(cn('text-body', 'text-meta')).toBe('text-meta')
  })
})
