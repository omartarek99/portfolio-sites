// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => ({}) }))
vi.mock('next/server', () => ({ connection: async () => {} }))
vi.mock('@/lib/portal/db', () => ({ db: async () => async () => [] }))

import { checkPassword, decoyHash, hashPassword, isCommonPassword } from '@/lib/portal/auth'

describe('passwords', () => {
  it('rejects the passwords everyone tries first, and the part of the email before the @', () => {
    expect(isCommonPassword('Password123')).toBe(true)
    expect(isCommonPassword('qwertyuiop')).toBe(true)
    expect(isCommonPassword('omar.t', 'omar.t@example.com')).toBe(true)
    expect(isCommonPassword('violet-lantern-42')).toBe(false)
  })

  it('checks a password against its hash, and the decoy hash never matches a real password', async () => {
    const stored = await hashPassword('violet-lantern-42')
    expect(await checkPassword('violet-lantern-42', stored)).toBe(true)
    expect(await checkPassword('violet-lantern-43', stored)).toBe(false)
    expect(await checkPassword('violet-lantern-42', await decoyHash())).toBe(false)
  })
})
