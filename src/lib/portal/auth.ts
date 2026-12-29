import 'server-only'
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'
import { promisify } from 'node:util'
import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { db, type User } from './db'

const derive = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  length: number,
  options: ScryptOptions,
) => Promise<Buffer>
const COOKIE = 'vz_session'
const DAYS = 30

// Cookies are signed with SESSION_SECRET. Until that is set the key comes from the database URL. Once
// it is set only it counts, so a leaked database address cannot be used to forge a session (setting it
// signs everyone out once). With neither there is no key at all, and no cookie is ever valid.
const keyFrom = (secret: string, label: string) => createHash('sha256').update(`${label}:${secret}`).digest()
const KEY = process.env.SESSION_SECRET
  ? keyFrom(process.env.SESSION_SECRET, 'vizo-session-v2')
  : process.env.DATABASE_URL
    ? keyFrom(process.env.DATABASE_URL, 'vizo-session')
    : null
/** A keyed hash: nobody without the key can make one or work back from it. */
export function mac(value: string): string {
  if (!KEY) throw new Error('No SESSION_SECRET or DATABASE_URL to sign with')
  return createHmac('sha256', KEY).update(value).digest('base64url')
}
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const validSignature = (payload: string, signature: string) => KEY !== null && same(mac(payload), signature)

/**
 * Cookie format: `id.expires.version.signature`. The version is the account's `session_version`:
 * changing a password or signing out everywhere raises it, which ends every other session at once.
 * Older cookies (`id.expires.signature`) count as version 0 until they expire.
 */
function readCookie(raw: string) {
  const parts = raw.split('.')
  const signature = parts.pop() ?? ''
  const [id = '', expires = '', version = '0'] = parts
  const payload = parts.join('.')
  if (parts.length < 2 || !signature || !validSignature(payload, signature) || Number(expires) < Date.now()) return null
  return { id, version: Number(version) || 0 }
}

// scrypt at the cost OWASP recommends (32 MB, three passes). Hashes made before it was raised have no
// `s2.` in front and Node's default cost; `needsRehash` finds them so a login can replace them.
const STRONG: ScryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 2 ** 20 }
const FIRST: ScryptOptions = { N: 2 ** 14, r: 8, p: 1 }
const PREFIX = 's2.'

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${PREFIX}${salt.toString('base64url')}.${(await derive(password, salt, 64, STRONG)).toString('base64url')}`
}

export async function checkPassword(password: string, stored: string) {
  const strong = stored.startsWith(PREFIX)
  const [salt = '', hash = ''] = (strong ? stored.slice(PREFIX.length) : stored).split('.')
  const made = await derive(password, Buffer.from(salt, 'base64url'), 64, strong ? STRONG : FIRST)
  return same(made.toString('base64url'), hash)
}

export const needsRehash = (stored: string) => !stored.startsWith(PREFIX)

export async function startSession(userId: string) {
  const sql = await db()
  const [row] = await sql`select session_version from users where id = ${userId}`
  const payload = `${userId}.${Date.now() + DAYS * 864e5}.${Number(row?.session_version ?? 0)}`
  ;(await cookies()).set(COOKIE, `${payload}.${mac(payload)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: DAYS * 86400,
  })
}

// A browser that has signed in to an account before carries proof of it. Strangers failing to log in
// can use up the account's tries, but never those of its owner on their own browser.
const KNOWN = 'vz_known'
export async function rememberBrowser(email: string) {
  ;(await cookies()).set(KNOWN, mac(`known:${email}`), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 365 * 86400,
  })
}
export async function knownBrowser(email: string): Promise<boolean> {
  return same((await cookies()).get(KNOWN)?.value ?? '', mac(`known:${email}`))
}

export async function endSession() {
  ;(await cookies()).delete(COOKIE)
}

/** Whether the visitor holds a valid session cookie. Checks the signature only (no database), so it is cheap enough for the header on every page. */
export async function hasSession(): Promise<boolean> {
  await connection()
  return readCookie((await cookies()).get(COOKIE)?.value ?? '') !== null
}

export async function currentUser(): Promise<User | null> {
  await connection() // the session check depends on the clock, so it runs per request
  const session = readCookie((await cookies()).get(COOKIE)?.value ?? '')
  if (!session) return null
  const sql = await db()
  const [row] = await sql`select id, email, name, role, session_version from users where id = ${session.id}`
  if (!row || Number(row.session_version) !== session.version) return null
  return { id: row.id, email: row.email, name: row.name, role: row.role } as User
}

/** A hash to compare against when the email is unknown, so unknown and known emails answer in the same time. */
let decoy: Promise<string> | undefined
export const decoyHash = () => (decoy ??= hashPassword('decoy-password-for-timing'))

/** Passwords everyone tries first. Not a full breach list: it stops the obvious. */
const COMMON = new Set(
  `password password1 password123 passw0rd 12345678 123456789 1234567890 qwertyuiop qwerty123 iloveyou
  admin123 welcome1 welcome123 letmein123 abc12345 11111111 00000000 1q2w3e4r 1qaz2wsx zaq12wsx monkey123
  dragon123 football1 baseball1 sunshine1 princess1 master123 shadow123 superman1 trustno1 changeme123
  vizo1234 vizo12345 qatar1234 doha12345`.split(/\s+/),
)
export const isCommonPassword = (password: string, email = '') =>
  COMMON.has(password.toLowerCase()) || (email.length > 0 && password.toLowerCase() === email.split('@')[0])
