import 'server-only'
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { db, type User } from './db'

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>
const COOKIE = 'vz_session'
const DAYS = 30

// The signing key comes from the database URL, so there is no second secret to manage.
const sign = (value: string) =>
  createHmac('sha256', createHash('sha256').update(`vizo-session:${process.env.DATABASE_URL}`).digest())
    .update(value)
    .digest('base64url')
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('base64url')}.${(await derive(password, salt, 64)).toString('base64url')}`
}

export async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split('.')
  return same((await derive(password, Buffer.from(salt, 'base64url'), 64)).toString('base64url'), hash)
}

export async function startSession(userId: string) {
  const payload = `${userId}.${Date.now() + DAYS * 864e5}`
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
  const [id, expires, signature] = ((await cookies()).get(COOKIE)?.value ?? '').split('.')
  return Boolean(signature) && same(sign(`${id}.${expires}`), signature) && Number(expires) >= Date.now()
}

export async function currentUser(): Promise<User | null> {
  await connection() // the session check depends on the clock, so it runs per request
  const [id, expires, signature] = ((await cookies()).get(COOKIE)?.value ?? '').split('.')
  if (!signature || !same(sign(`${id}.${expires}`), signature) || Number(expires) < Date.now()) return null
  const sql = await db()
  return (
    ((await sql`select id, email, name, role from users where id = ${id}`)[0] as User | undefined) ?? null
  )
}
