import { describe, expect, it } from 'vitest'
import { isUploadUrl, splitLinks, contactHref } from '@/lib/portal/request'

const file = 'https://abc123.public.blob.vercel-storage.com/enquiries/logo-x1.png'

describe('portal upload links', () => {
  it('accepts only files in our upload storage', () => {
    expect(isUploadUrl(file)).toBe(true)
    for (const url of [
      'https://evil.example/enquiries/a.png',
      'https://abc123.public.blob.vercel-storage.com.evil.example/enquiries/a.png',
      'https://evil.example/?u=' + file,
      file + ' https://evil.example',
      'javascript:alert(1)',
      '',
    ])
      expect(isUploadUrl(url), url).toBe(false)
  })

  it('splits a message so upload links sit at the odd positions', () => {
    expect(splitLinks(`Files:\n- logo.png: ${file}`)).toEqual(['Files:\n- logo.png: ', file, ''])
    expect(splitLinks('see https://evil.example')).toEqual(['see https://evil.example'])
  })
})

describe('contactHref', () => {
  it('links emails and phone numbers, and nothing else', () => {
    expect(contactHref('a@b.co')).toBe('mailto:a@b.co')
    expect(contactHref('+974 5555-1234')).toBe('tel:+97455551234')
    expect(contactHref('a@b.co?bcc=x@y.co')).toBeNull()
    expect(contactHref('javascript:alert(1)')).toBeNull()
    expect(contactHref('call me')).toBeNull()
  })
})
