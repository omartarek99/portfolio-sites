// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The attacks the portal has to stand up to, run through the real server actions on a real Postgres
 * (in memory). Only the network edge is replaced: cookies, headers, redirects and the bot check.
 */
const pg = new PGlite()
const jar = new Map<string, string>()
let address = '1.1.1.1'

vi.stubEnv('DATABASE_URL', 'postgres://test')
vi.stubEnv('SESSION_SECRET', 'a-test-secret')
vi.stubEnv('ADMIN_EMAIL', 'owner@vizo.test')
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts: TemplateStringsArray, ...values: unknown[]) =>
    (await pg.query(parts.reduce((sql, part, i) => `${sql}$${i}${part}`), values)).rows,
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': address }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}))
vi.mock('next/server', () => ({ connection: async () => {} }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
class Redirected extends Error {}
class Missing extends Error {}
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Redirected(to)
  },
  notFound: () => {
    throw new Missing()
  },
}))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'en', getTranslations: async () => () => '' }))
vi.mock('@/components/marketing/site', () => ({ localePath: (_: string, path: string) => path }))
vi.mock('@/lib/portal/bot', () => ({ isBot: async () => false }))

const actions = await import('@/lib/portal/actions')
const team = await import('@/lib/portal/team')
const requests = await import('@/lib/portal/requests')
const auth = await import('@/lib/portal/auth')
const { db } = await import('@/lib/portal/db')
const files = await import('@/app/api/file/[kind]/[id]/[n]/route')

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}
/** 'in' when the action redirected (it worked), else its error. */
const outcome = async (action: Promise<{ error?: string; sent?: boolean } | undefined>) => {
  try {
    const state = await action
    return state?.error ?? (state?.sent ? 'sent' : 'nothing')
  } catch (error) {
    if (error instanceof Redirected) return 'in'
    throw error
  }
}
const GOOD = 'violet-lantern-42'
const register = (email: string, password = GOOD) =>
  outcome(actions.register(undefined, form({ name: 'N', email, password })))
const login = (email: string, password = GOOD) => outcome(actions.login(undefined, form({ email, password })))
const roleOf = async (email: string) =>
  (await pg.query<{ role: string }>('select role from users where email = $1', [email])).rows[0]?.role
const lead = () => outcome(actions.sendLead(undefined, form({ name: 'A', contact: 'a@b.co', details: 'Hello' })))

beforeEach(async () => {
  await db()
  await pg.exec('delete from messages; delete from projects; delete from leads; delete from login_attempts; delete from users')
  jar.clear()
  address = '1.1.1.1'
})

describe('becoming the admin', () => {
  it('goes to the owner address once, and never again from the public form', async () => {
    expect(await register('first@x.test')).toBe('in')
    expect(await roleOf('first@x.test')).toBe('client')
    expect(await register('owner@vizo.test')).toBe('in')
    expect(await roleOf('owner@vizo.test')).toBe('admin')
    // The owner moves to another address; someone else registers the freed one.
    await pg.query(`update users set email = 'moved@vizo.test' where email = 'owner@vizo.test'`)
    expect(await register('owner@vizo.test')).toBe('in')
    expect(await roleOf('owner@vizo.test')).toBe('client')
  })

  it('is refused to a client who calls the admin actions directly', async () => {
    await register('owner@vizo.test')
    await register('client@x.test')
    const { rows } = await pg.query<{ id: string }>(`select id from users where email = 'client@x.test'`)
    await expect(team.makeAdmin(form({ userId: rows[0]!.id }))).rejects.toBeInstanceOf(Missing)
    await expect(requests.updateRequest(form({ projectId: 'x', status: 'active', progress: '1' }))).rejects.toBeInstanceOf(Missing)
    await expect(actions.deleteLead(form({ leadId: 'x' }))).rejects.toBeInstanceOf(Missing)
    expect(await roleOf('client@x.test')).toBe('client')
  })
})

describe('guessing passwords', () => {
  it('stops one visitor after ten tries on an account, even with the right password', async () => {
    await register('client@x.test')
    jar.clear()
    for (let i = 0; i < 10; i++) expect(await login('client@x.test', `wrong-guess-${i}`)).toBe('login')
    expect(await login('client@x.test')).toBe('slow')
  }, 60_000)

  it('stops a guesser who changes address, without locking the owner out of their own browser', async () => {
    await register('client@x.test')
    const owner = new Map(jar)
    jar.clear()
    for (let i = 0; i < 31; i++) {
      address = `2.2.2.${i}`
      await login('client@x.test', 'wrong-guess')
    }
    address = '2.2.2.99'
    expect(await login('client@x.test')).toBe('slow')
    for (const [name, value] of owner) jar.set(name, value)
    address = '1.1.1.1'
    expect(await login('client@x.test')).toBe('in')
  }, 60_000)

  it('stops one visitor trying many accounts, and counts an IPv6 network as one visitor', async () => {
    for (let i = 0; i < 40; i++) {
      address = `2001:db8:1:2::${i}`
      expect(await login(`someone${i}@x.test`, 'wrong-guess')).toBe('login')
    }
    expect(await login('another@x.test', 'wrong-guess')).toBe('slow')
  }, 60_000)

  it('keeps no address or email in the table of tries', async () => {
    await login('someone@x.test', 'wrong-guess')
    const { rows } = await pg.query<{ key: string }>('select key from login_attempts')
    expect(rows.length).toBe(3)
    expect(JSON.stringify(rows)).not.toMatch(/someone|1\.1\.1\.1/)
  })
})

describe('sessions', () => {
  it('refuses forged and altered cookies, and ones signed with the database address', async () => {
    await register('owner@vizo.test')
    await register('client@x.test')
    const [id, expires, version, signature] = jar.get('vz_session')!.split('.')
    expect((await auth.currentUser())?.email).toBe('client@x.test')
    const { rows } = await pg.query<{ id: string }>(`select id from users where role = 'admin'`)
    const { createHash, createHmac } = await import('node:crypto')
    const oldKey = createHash('sha256').update('vizo-session:postgres://test').digest()
    const payload = `${rows[0]!.id}.${expires}.${version}`
    for (const cookie of [
      `${payload}.${signature}`,
      `${payload}.${createHmac('sha256', oldKey).update(payload).digest('base64url')}`,
      `${id}.${Number(expires) + 1e9}.${version}.${signature}`,
      `${payload}.`,
      '',
    ]) {
      jar.set('vz_session', cookie)
      expect(await auth.currentUser()).toBeNull()
    }
  })

  it('ends a stolen session when the password changes', async () => {
    await register('client@x.test')
    const stolen = jar.get('vz_session')!
    await actions.changePassword(undefined, form({ current: GOOD, next: 'amber-harbour-77' }))
    jar.set('vz_session', stolen)
    expect(await auth.currentUser()).toBeNull()
  })

  it('replaces a password hash made at the old cost on the next login', async () => {
    await register('client@x.test')
    const { scryptSync } = await import('node:crypto')
    const salt = Buffer.alloc(16, 7)
    const old = `${salt.toString('base64url')}.${scryptSync(GOOD, salt, 64).toString('base64url')}`
    await pg.query('update users set pass = $1', [old])
    expect(await login('client@x.test')).toBe('in')
    const { rows } = await pg.query<{ pass: string }>('select pass from users')
    expect(rows[0]!.pass.startsWith('s2.')).toBe(true)
    expect(await login('client@x.test')).toBe('in')
  })
})

describe('other people’s data and flooding', () => {
  it('ignores a client writing in, or changing, someone else’s project', async () => {
    await register('victim@x.test')
    const { rows } = await pg.query<{ id: string }>('select id from users')
    await pg.query(`insert into projects (id, name, client_id, phone) values ('p1', 'Private', $1, '1')`, [rows[0]!.id])
    await register('attacker@x.test')
    await actions.postMessage(form({ projectId: 'p1', body: 'hi' }))
    await actions.updateContact(form({ projectId: 'p1', phone: '+97400000000', email: 'evil@x.test' }))
    expect((await pg.query('select * from messages')).rows).toEqual([])
    expect((await pg.query<{ phone: string }>('select phone from projects')).rows[0]!.phone).toBe('1')
  })

  it('lets one visitor send five enquiries an hour while others still get through', async () => {
    for (let i = 0; i < 5; i++) expect(await lead()).toBe('sent')
    expect(await lead()).toBe('busy')
    address = '3.3.3.3'
    expect(await lead()).toBe('sent')
  })

  it('stops one visitor opening accounts in bulk', async () => {
    for (let i = 0; i < 8; i++) expect(await register(`bulk${i}@x.test`)).toBe('in')
    expect(await register('bulk9@x.test')).toBe('slow')
  }, 60_000)

  it('stores hostile text as text', async () => {
    const evil = `'); drop table users; -- <script>alert(1)</script>`
    expect(await outcome(actions.sendLead(undefined, form({ name: evil, contact: 'a@b.co', details: evil })))).toBe('sent')
    expect((await pg.query<{ details: string }>('select details from leads')).rows[0]!.details).toBe(evil)
    expect((await pg.query('select * from users')).rows).toEqual([])
  })
})

describe('files customers send', () => {
  const stored = 'https://abc123.public.blob.vercel-storage.com/enquiries/plan-x1.pdf'
  const open = (kind: string, id: string, n = '0') =>
    files.GET(new Request('http://localhost'), { params: Promise.resolve({ kind, id, n }) })

  it('opens for the customer and the admin only, as a download, and never from another address', async () => {
    const fetched = vi.fn(async (_url: string) => new Response('data', { headers: { 'content-type': 'text/html' } }))
    vi.stubGlobal('fetch', fetched)
    await register('owner@vizo.test')
    const admin = jar.get('vz_session')!
    await register('customer@x.test')
    const customer = jar.get('vz_session')!
    const { rows } = await pg.query<{ id: string }>(`select id from users where email = 'customer@x.test'`)
    await pg.query(`insert into projects (id, name, client_id) values ('p1', 'P', $1)`, [rows[0]!.id])
    await pg.query(`insert into messages (id, project_id, author_id, body) values ('m1', 'p1', $1, $2)`, [
      rows[0]!.id,
      `see https://evil.example/a.pdf\n- plan.pdf: ${stored}`,
    ])
    await pg.query(`insert into leads (id, name, contact, details) values ('l1', 'A', 'a@b.co', $1)`, [stored])

    for (const session of [customer, admin]) {
      jar.set('vz_session', session)
      const response = await open('message', 'm1')
      expect(response.status).toBe(200)
      // Whatever type storage reports, it is saved to disk rather than run as a page of this site.
      expect(response.headers.get('content-type')).toBe('application/octet-stream')
      expect(response.headers.get('content-disposition')).toMatch(/^attachment/)
    }
    expect((await open('lead', 'l1')).status).toBe(200)
    expect(new Set(fetched.mock.calls.map(([url]) => url))).toEqual(new Set([stored]))

    jar.set('vz_session', customer)
    expect((await open('lead', 'l1')).status).toBe(404)
    for (const n of ['1', '-1', '1e1', 'x']) expect((await open('message', 'm1', n)).status).toBe(404)
    await register('stranger@x.test')
    expect((await open('message', 'm1')).status).toBe(404)
    jar.clear()
    expect((await open('message', 'm1')).status).toBe(404)
    vi.unstubAllGlobals()
  })
})
