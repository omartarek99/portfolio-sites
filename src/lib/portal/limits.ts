import 'server-only'
import { headers } from 'next/headers'
import { mac } from './auth'
import { db } from './db'

/**
 * Caps on what one visitor or account may do in a stretch of time. Every try is one row in
 * `login_attempts`, recorded before it is counted, so parallel requests cannot slip past a cap.
 * Only keyed hashes are stored: no address or email can be read back from the table.
 */

/** The visitor's network address. Vercel sets the header itself, so a visitor cannot choose it. */
async function visitor(): Promise<string> {
  const address = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? ''
  // One home or phone owns a whole IPv6 /64 and can use any address in it: count them as one.
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address
}

/** Records a try and says whether `who` (the visitor by default) is now over `max` in the last `minutes`. */
export async function overLimit(kind: string, max: number, minutes: number, who?: string): Promise<boolean> {
  const key = `${kind}:${mac(`limit:${who ?? (await visitor())}`)}`
  const sql = await db()
  await sql`delete from login_attempts where at < now() - interval '1 day'`
  await sql`insert into login_attempts (key) values (${key})`
  const [row] = await sql`
    select count(*)::int as n from login_attempts
    where key = ${key} and at > now() - make_interval(mins => ${minutes}::int)`
  return Number(row?.n) > max
}

/** Forgets the tries of one kind: called when the person turned out to be who they said. */
export async function clearLimit(kind: string, who: string) {
  const sql = await db()
  await sql`delete from login_attempts where key = ${`${kind}:${mac(`limit:${who}`)}`}`
}

/** The visitor and something else together, for a cap on one visitor trying one account. */
export const visitorAnd = async (value: string) => `${await visitor()}|${value}`
