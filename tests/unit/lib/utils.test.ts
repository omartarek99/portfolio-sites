import { describe, expect, it } from 'vitest'
import { cn, initials, isRecord } from '@/lib/utils'

describe('isRecord', () => {
  it('is true for plain objects only', () => {
    expect(isRecord({})).toBe(true)
    expect(isRecord({ a: 1 })).toBe(true)
    expect(isRecord([])).toBe(false)
    expect(isRecord(null)).toBe(false)
    expect(isRecord('x')).toBe(false)
    expect(isRecord(undefined)).toBe(false)
  })
})

describe('initials', () => {
  it('takes the first letter of the first two words', () => {
    expect(initials('Layla Haddad')).toBe('LH')
    expect(initials('  layla   haddad  khoury ')).toBe('LH')
    expect(initials('Layla')).toBe('L')
    expect(initials('')).toBe('')
  })
})

describe('cn', () => {
  it('merges classes and resolves Tailwind conflicts', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4')
    expect(cn('text-ink', false && 'hidden', undefined, 'font-bold')).toBe('text-ink font-bold')
  })
})
