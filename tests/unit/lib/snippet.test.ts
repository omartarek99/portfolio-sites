import { describe, expect, it } from 'vitest'
import { snippet } from '@/lib/snippet'

describe('snippet', () => {
  it('returns text that already fits, untouched', () => {
    expect(snippet('Short and sweet.', 155)).toBe('Short and sweet.')
    expect(snippet('x'.repeat(155), 155)).toBe('x'.repeat(155))
  })

  it('cuts at a word boundary and marks the cut', () => {
    const out = snippet('The quick brown fox jumps over the lazy dog', 20)
    expect(out).toBe('The quick brown fox…')
    expect(out.endsWith(' …')).toBe(false)
  })

  it('never ends in the middle of a word', () => {
    const text = 'Seven distinct sections stretch across several screens of copy here'
    for (const max of [10, 17, 25, 33, 41]) {
      const out = snippet(text, max)
      expect(text.startsWith(out.slice(0, -1)), String(max)).toBe(true)
      const next = text[out.length - 1]
      expect(next === ' ' || next === undefined, `${max}: "${out}"`).toBe(true)
    }
  })

  it('keeps letters s and S: only whitespace and the trailing partial word are dropped', () => {
    expect(snippet('Success stories always inspire teams everywhere', 24)).toBe('Success stories always…')
  })

  it('hard-cuts a single word that is longer than the limit', () => {
    expect(snippet('abcdefghijklmnopqrstuvwxyz', 10)).toBe('abcdefghij…')
  })

  it('works on Arabic text', () => {
    const text = 'لا تجمع هذه المنصة إلا ما تختار مشاركته عادةً اسمك ورقم هاتفك'
    const out = snippet(text, 30)
    expect(out.endsWith('…')).toBe(true)
    expect(out.length).toBeLessThanOrEqual(31)
    expect(text.startsWith(out.slice(0, -1))).toBe(true)
  })
})
