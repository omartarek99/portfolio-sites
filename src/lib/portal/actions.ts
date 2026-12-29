'use server'

import { nanoid } from 'nanoid'
import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { localePath } from '@/components/marketing/site'
import { isBot } from './bot'
import {
  checkPassword,
  currentUser,
  decoyHash,
  endSession,
  hashPassword,
  isCommonPassword,
  knownBrowser,
  needsRehash,
  rememberBrowser,
  startSession,
} from './auth'
import { db, STATUSES, type Status, type User } from './db'
import { clearLimit, overLimit, visitorAnd } from './limits'
import { cleanEmail, cleanPhone, isUploadUrl, MAX_PENDING, SERVICES } from './request'

export type AuthState = { error?: string } | undefined

const MAX_LOGIN_TRIES = 10
// Per visitor over all accounts: stops one password being tried on many of them.
const MAX_VISITOR_TRIES = 40
// Per email alone, whatever the visitor's address: slows a guesser who rotates addresses.
const MAX_EMAIL_TRIES = 30
// Enquiries per hour: from one visitor, and from everyone together.
const MAX_LEADS_EACH = 5
const MAX_LEADS_ALL = 60
const MIN_PASSWORD = 10
/**
 * The only address that may become the admin by registering, when ADMIN_EMAIL is set. Unset: the first
 * account is the admin. Either way only while there is no admin yet: addresses are not verified, so a
 * site that has its admin never makes another one from the public form.
 */
const ADMIN_EMAIL = process.env.ADMIN_EMAIL?.trim().toLowerCase()

const text = (form: FormData, key: string, max: number) =>
  String(form.get(key) ?? '')
    .trim()
    .slice(0, max)
const go = async (path: string): Promise<never> => redirect(localePath(await getLocale(), path))
const refresh = () => {
  revalidatePath('/portal', 'layout')
  revalidatePath('/dashboard', 'layout')
}

/** Where to go after logging in or registering: back to Services when the form came from there, else the portal. */
const afterAuth = (form: FormData) => (form.get('next') === 'services' ? '/services#work' : '/portal')

async function member(): Promise<User> {
  return (await currentUser()) ?? (await go('/login'))
}

async function admin(): Promise<User> {
  const user = await member()
  if (user.role !== 'admin') notFound()
  return user
}

export async function register(_: AuthState, form: FormData): Promise<AuthState> {
  if (await isBot()) return { error: 'slow' }
  const [name, email, password] = [
    text(form, 'name', 80),
    text(form, 'email', 120).toLowerCase(),
    text(form, 'password', 200),
  ]
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: 'invalid' }
  if (password.length < MIN_PASSWORD) return { error: 'short' }
  if (isCommonPassword(password, email)) return { error: 'common' }
  if (await overLimit('register', 8, 60)) return { error: 'slow' }
  const sql = await db()
  // With ADMIN_EMAIL set only that address becomes the admin. Without it, the first account does.
  const [row] = await sql`
    insert into users (id, email, name, pass, role)
    values (${nanoid()}, ${email}, ${name}, ${await hashPassword(password)},
      case when exists (select 1 from users where role = 'admin') then 'client'
           when ${ADMIN_EMAIL ?? null}::text is not null then (case when ${email} = ${ADMIN_EMAIL ?? null}::text then 'admin' else 'client' end)
           when exists (select 1 from users) then 'client' else 'admin' end)
    on conflict (email) do nothing returning id`
  if (!row) return { error: 'taken' }
  await rememberBrowser(email)
  await startSession(row.id as string)
  return go(afterAuth(form))
}

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
  if (await isBot()) return { error: 'slow' }
  const sql = await db()
  const email = text(form, 'email', 120).toLowerCase()
  // Three caps in 15 minutes: this visitor on this account, this visitor on any account, and this account
  // from anywhere. The last does not apply to a browser its owner has used, so strangers cannot lock them out.
  const pair = await visitorAnd(email)
  const slow = [
    await overLimit('login', MAX_LOGIN_TRIES, 15, pair),
    await overLimit('visitor', MAX_VISITOR_TRIES, 15),
    (await overLimit('email', MAX_EMAIL_TRIES, 15, email)) && !(await knownBrowser(email)),
  ]
  if (slow.includes(true)) return { error: 'slow' }
  const [row] = await sql`select id, pass from users where email = ${email}`
  // An unknown email still pays for one password check, so the answer takes the same time.
  const password = text(form, 'password', 200)
  const ok = await checkPassword(password, (row?.pass as string | undefined) ?? (await decoyHash()))
  if (!row || !ok) return { error: 'login' }
  await clearLimit('login', pair)
  // A hash from before the cost was raised is replaced now, while the password is at hand.
  if (needsRehash(row.pass as string)) await sql`update users set pass = ${await hashPassword(password)} where id = ${row.id}`
  await rememberBrowser(email)
  await startSession(row.id as string)
  return go(afterAuth(form))
}

export type PasswordState = { error?: 'wrong' | 'short' | 'common' | 'slow'; done?: boolean } | undefined

/** A signed-in person changes their password. Every other session of the account ends; this one stays. */
export async function changePassword(_: PasswordState, form: FormData): Promise<PasswordState> {
  const user = await member()
  const sql = await db()
  const next = text(form, 'next', 200)
  // A session left open on a shared computer must not become a way to guess the password.
  if (await overLimit('password', 10, 15, user.id)) return { error: 'slow' }
  const [row] = await sql`select pass from users where id = ${user.id}`
  if (!row || !(await checkPassword(text(form, 'current', 200), row.pass as string))) return { error: 'wrong' }
  if (next.length < MIN_PASSWORD) return { error: 'short' }
  if (isCommonPassword(next, user.email)) return { error: 'common' }
  await sql`update users set pass = ${await hashPassword(next)}, session_version = session_version + 1 where id = ${user.id}`
  await startSession(user.id)
  return { done: true }
}

/** Ends every session of the account on every device, then signs this one back in. */
export async function signOutEverywhere() {
  const user = await member()
  const sql = await db()
  await sql`update users set session_version = session_version + 1 where id = ${user.id}`
  await startSession(user.id)
  return go('/account')
}

export async function logout() {
  await endSession()
  return go('/')
}

export async function createProject(form: FormData) {
  await admin()
  const sql = await db()
  const id = nanoid()
  await sql`insert into projects (id, name, blurb, client_id) values (${id}, ${text(form, 'name', 100)}, ${text(form, 'blurb', 400)}, ${text(form, 'clientId', 40) || null})`
  return go(`/portal/${id}`)
}

/**
 * The same request from a visitor without an account. Nothing is tied to an account: it reaches the
 * team's Requests as a website enquiry, with the project, contact details, budget, deadline and files.
 */
export async function requestAsGuest(_: RequestState, form: FormData): Promise<RequestState> {
  if (await isBot()) return { error: 'busy' }
  // Honeypot: people never see this field, so only bots fill it.
  if (text(form, 'website', 100)) return { sent: true }
  const brief = await getTranslations('marketing.enquiry.form')
  const person = text(form, 'person', 80)
  const name = text(form, 'name', 100)
  const service = SERVICES.find((s) => s === text(form, 'service', 20))
  const budget = (brief.raw('budgets') as string[])[Number(text(form, 'budget', 2))]
  const deadline = (brief.raw('deadlines') as string[])[Number(text(form, 'deadline', 2))]
  const phone = cleanPhone(text(form, 'phone', 30))
  const email = cleanEmail(text(form, 'email', 120))
  if (!person || !name || !service || !budget || !deadline) return { error: 'invalid' }
  if (!phone || !email) return { error: 'contact' }
  const names = form.getAll('fileName').map(String)
  const files = form
    .getAll('fileUrl')
    .map(String)
    .slice(0, 3)
    .flatMap((url, i) =>
      url.length < 500 && isUploadUrl(url) ? [`- ${(names[i] ?? '').slice(0, 80)}: ${url}`] : [],
    )
  const details = [
    `${brief(`services.${service}`)}: ${name}`,
    `${brief('budget')}: ${budget} · ${brief('deadline')}: ${deadline}`,
    text(form, 'details', 1200),
    files.length > 0 ? `${brief('files')}:\n${files.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
  // The same hourly caps as the short enquiry form.
  if (await overLimit('lead', MAX_LEADS_EACH, 60)) return { error: 'busy' }
  const sql = await db()
  const [row] = await sql`
    insert into leads (id, name, contact, details)
    select ${nanoid()}, ${person}, ${`${phone} · ${email}`}, ${details}
    where (select count(*) from leads where created > now() - interval '1 hour') < ${MAX_LEADS_ALL}
    returning id`
  return row ? { sent: true } : { error: 'busy' }
}

export type RequestState = { error?: 'invalid' | 'limit' | 'contact' | 'busy'; sent?: boolean } | undefined

/** A signed-in client asks for a project; it waits as 'requested' until the admin answers. */
export async function requestProject(_: RequestState, form: FormData): Promise<RequestState> {
  if (await isBot()) return { error: 'busy' }
  const user = await member()
  const brief = await getTranslations('marketing.enquiry.form')
  const name = text(form, 'name', 100)
  const service = SERVICES.find((s) => s === text(form, 'service', 20))
  const budget = (brief.raw('budgets') as string[])[Number(text(form, 'budget', 2))]
  const deadline = (brief.raw('deadlines') as string[])[Number(text(form, 'deadline', 2))]
  const phone = cleanPhone(text(form, 'phone', 30))
  const email = cleanEmail(text(form, 'email', 120))
  if (!name || !service || !budget || !deadline) return { error: 'invalid' }
  if (!phone || !email) return { error: 'contact' }
  const blurb = [
    brief(`services.${service}`),
    `${brief('budget')}: ${budget}`,
    `${brief('deadline')}: ${deadline}`,
  ].join(' · ')

  const names = form.getAll('fileName').map(String)
  const files = form
    .getAll('fileUrl')
    .map(String)
    .slice(0, 3)
    .flatMap((url, i) =>
      url.length < 500 && isUploadUrl(url) ? [`- ${(names[i] ?? '').slice(0, 80)}: ${url}`] : [],
    )
  const first = [
    text(form, 'details', 1200),
    files.length > 0 ? `${brief('files')}:\n${files.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')

  const sql = await db()
  const id = nanoid()
  const [row] = await sql`
    insert into projects (id, name, blurb, client_id, status, service, phone, email)
    select ${id}, ${name}, ${blurb}, ${user.id}, 'requested', ${service}, ${phone}, ${email}
    where (select count(*) from projects where client_id = ${user.id} and status = 'requested') < ${MAX_PENDING}
    returning id`
  if (!row) return { error: 'limit' }
  if (first)
    await sql`insert into messages (id, project_id, author_id, body) values (${nanoid()}, ${id}, ${user.id}, ${first})`
  // The automatic answer under the customer's message: the team replies within 24 hours.
  await sql`insert into messages (id, project_id, author_id, body, event) values (${nanoid()}, ${id}, ${user.id}, '', 'received')`
  return go(`/portal/${id}`)
}

/** The admin accepts or declines a request. A declined one can still be accepted later. */
export async function reviewRequest(form: FormData) {
  await admin()
  const decision = text(form, 'decision', 10)
  if (decision !== 'active' && decision !== 'declined') return
  const sql = await db()
  await sql`update projects set status = ${decision} where id = ${text(form, 'projectId', 40)} and status <> 'active'`
  refresh()
}

/** The customer (or the admin) changes how to reach them about a project. Invalid values are ignored. */
export async function updateContact(form: FormData) {
  const user = await member()
  const phone = cleanPhone(text(form, 'phone', 30))
  const email = cleanEmail(text(form, 'email', 120))
  if (!phone || !email) return
  const sql = await db()
  await sql`update projects set phone = ${phone}, email = ${email}
    where id = ${text(form, 'projectId', 40)} and (${user.role === 'admin'} or client_id = ${user.id})`
  refresh()
}

export async function assignClient(form: FormData) {
  await admin()
  const sql = await db()
  await sql`update projects set client_id = ${text(form, 'clientId', 40) || null} where id = ${text(form, 'projectId', 40)}`
  refresh()
}

export async function addMilestone(form: FormData) {
  await admin()
  const sql = await db()
  const title = text(form, 'title', 120)
  if (!title) return
  await sql`insert into milestones (id, project_id, title, detail, due) values (${nanoid()}, ${text(form, 'projectId', 40)}, ${title}, ${text(form, 'detail', 600)}, ${/^\d{4}-\d{2}-\d{2}$/.test(text(form, 'due', 10)) ? text(form, 'due', 10) : null}::date)`
  refresh()
}

/** Admins move a milestone anywhere; a client may only approve or reject one that is in review. */
export async function setStatus(form: FormData) {
  const user = await member()
  const status = text(form, 'status', 10) as Status
  if (!STATUSES.includes(status)) return
  const sql = await db()
  // A real move also posts an update card in the chat; its body is the project's progress after the move.
  await sql`
    with moved as (
      update milestones m set status = ${status}, updated = now() from projects p
      where m.id = ${text(form, 'milestoneId', 40)} and p.id = m.project_id and m.status <> ${status}
        and (${user.role === 'admin'} or (p.client_id = ${user.id} and m.status = 'review' and ${status} in ('doing', 'done')))
      returning m.id, m.project_id
    )
    insert into messages (id, project_id, milestone_id, author_id, body, event)
    select ${nanoid()}, moved.project_id, moved.id, ${user.id},
      (select (count(*) filter (where status = 'done' and id <> moved.id) + ${status === 'done' ? 1 : 0}) || '/' || count(*)
        from milestones where project_id = moved.project_id), ${status}
    from moved`
  refresh()
}

export async function postMessage(form: FormData) {
  const user = await member()
  const body = text(form, 'body', 2000)
  if (!body) return
  if (user.role !== 'admin' && (await overLimit('message', 20, 5, user.id))) return
  const sql = await db()
  const projectId = text(form, 'projectId', 40)
  await sql`
    insert into messages (id, project_id, milestone_id, author_id, body)
    select ${nanoid()}, p.id, (select id from milestones where id = ${text(form, 'milestoneId', 40) || null} and project_id = p.id), ${user.id}, ${body}
    from projects p where p.id = ${projectId} and (${user.role === 'admin'} or p.client_id = ${user.id})`
  refresh()
}

export type LeadState = { error?: 'invalid' | 'busy'; sent?: boolean } | undefined

/** An enquiry from a visitor without an account. The admin reads it in the portal. */
export async function sendLead(_: LeadState, form: FormData): Promise<LeadState> {
  if (await isBot()) return { error: 'busy' }
  // Honeypot: people never see this field, so only bots fill it.
  if (text(form, 'website', 100)) return { sent: true }
  const [name, contact, details] = [
    text(form, 'name', 80),
    text(form, 'contact', 120),
    text(form, 'details', 1200),
  ]
  if (!name || contact.length < 5 || !details) return { error: 'invalid' }
  // Sent from a service in Recent work: say which one.
  const topic = text(form, 'topic', 60)
  const message = topic ? `${topic}\n\n${details}` : details
  // One visitor cannot use up everyone's share: a few each, then a cap on the whole hour.
  if (await overLimit('lead', MAX_LEADS_EACH, 60)) return { error: 'busy' }
  const sql = await db()
  const [row] = await sql`
    insert into leads (id, name, contact, details)
    select ${nanoid()}, ${name}, ${contact}, ${message}
    where (select count(*) from leads where created > now() - interval '1 hour') < ${MAX_LEADS_ALL}
    returning id`
  return row ? { sent: true } : { error: 'busy' }
}

export async function deleteLead(form: FormData) {
  await admin()
  const sql = await db()
  await sql`delete from leads where id = ${text(form, 'leadId', 40)}`
  refresh()
}
