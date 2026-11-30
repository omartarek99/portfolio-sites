import { describe, expect, it } from 'vitest'
import { UPLOAD_ACCEPT, UPLOAD_TYPES } from '@/lib/uploads'

describe('upload types', () => {
  it('lists exact types only: Vercel Blob reads `type/*` as a wildcard', () => {
    for (const type of UPLOAD_TYPES) expect(type, type).not.toContain('*')
  })

  it('never admits SVG, which can carry script onto public storage', () => {
    expect(UPLOAD_TYPES.some((type) => type.includes('svg'))).toBe(false)
    expect(UPLOAD_ACCEPT).not.toMatch(/svg|\*/)
  })

  it('still accepts the photo formats phones produce, and documents', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/heic', 'application/pdf']) {
      expect(UPLOAD_TYPES, type).toContain(type)
    }
  })

  it('offers in the file picker every image type the server allows', () => {
    const accept = UPLOAD_ACCEPT.split(',')
    for (const type of UPLOAD_TYPES.filter((t) => t.startsWith('image/')))
      expect(accept, type).toContain(type)
  })
})
