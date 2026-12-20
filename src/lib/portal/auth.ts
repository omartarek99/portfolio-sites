import 'server-only'
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { db, type User } from './db'

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>
const COOKIE = 'vz_session'
const DAYS = 30

// Cookies are signed with SESSION_SECRET. Until that is set, the key comes from the database URL, and
// once it is set the old key still verifies, so nobody is signed out by the change.
const keyFrom = (secret: string, label: string) => createHash('sha256').update(`${label}:${secret}`).digest()
const KEYS = [
  process.env.SESSION_SECRET ? keyFrom(process.env.SESSION_SECRET, 'vizo-session-v2') : null,
  keyFrom(process.env.DATABASE_URL ?? '', 'vizo-session'),
].filter((key) => key !== null)
const sign = (value: string, key = KEYS[0]) => createHmac('sha256', key).update(value).digest('base64url')
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const validSignature = (payload: string, signature: string) => KEYS.some((key) => same(sign(payload, key), signature))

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

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('base64url')}.${(await derive(password, salt, 64)).toString('base64url')}`
}

export async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split('.')
  return same((await derive(password, Buffer.from(salt, 'base64url'), 64)).toString('base64url'), hash)
}

export async function startSession(userId: string) {
  const sql = await db()
  const [row] = await sql`select session_version from users where id = ${userId}`
  const payload = `${userId}.${Date.now() + DAYS * 864e5}.${Number(row?.session_version ?? 0)}`
  ;(await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: DAYS * 86400,
  })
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
