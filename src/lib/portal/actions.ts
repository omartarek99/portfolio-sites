'use server'

import { nanoid } from 'nanoid'
import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { localePath } from '@/components/marketing/site'
import { checkPassword, currentUser, endSession, hashPassword, startSession } from './auth'
import { db, STATUSES, type Status, type User } from './db'

export type AuthState = { error?: string } | undefined

const text = (form: FormData, key: string, max: number) =>
  String(form.get(key) ?? '')
    .trim()
    .slice(0, max)
const go = async (path: string): Promise<never> => redirect(localePath(await getLocale(), path))
const refresh = () => revalidatePath('/portal', 'layout')

async function member(): Promise<User> {
  return (await currentUser()) ?? (await go('/login'))
}

async function admin(): Promise<User> {
  const user = await member()
  if (user.role !== 'admin') notFound()
  return user
}

export async function register(_: AuthState, form: FormData): Promise<AuthState> {
  const [name, email, password] = [
    text(form, 'name', 80),
    text(form, 'email', 120).toLowerCase(),
    text(form, 'password', 200),
  ]
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: 'invalid' }
  if (password.length < 8) return { error: 'short' }
  const sql = await db()
  // The first account becomes the admin; everyone after is a client.
  const [row] = await sql`
    insert into users (id, email, name, pass, role)
    values (${nanoid()}, ${email}, ${name}, ${await hashPassword(password)}, case when exists (select 1 from users) then 'client' else 'admin' end)
    on conflict (email) do nothing returning id`
  if (!row) return { error: 'taken' }
  await startSession(row.id as string)
  return go('/portal')
}

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
  const sql = await db()
  const [row] = await sql`select id, pass from users where email = ${text(form, 'email', 120).toLowerCase()}`
  if (!row || !(await checkPassword(text(form, 'password', 200), row.pass as string)))
    return { error: 'login' }
  await startSession(row.id as string)
  return go('/portal')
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
  await sql`insert into milestones (id, project_id, title, detail, due) values (${nanoid()}, ${text(form, 'projectId', 40)}, ${title}, ${text(form, 'detail', 600)}, ${text(form, 'due', 10) || null}::date)`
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
  const sql = await db()
  const projectId = text(form, 'projectId', 40)
  await sql`
    insert into messages (id, project_id, milestone_id, author_id, body)
    select ${nanoid()}, p.id, (select id from milestones where id = ${text(form, 'milestoneId', 40) || null} and project_id = p.id), ${user.id}, ${body}
    from projects p where p.id = ${projectId} and (${user.role === 'admin'} or p.client_id = ${user.id})`
  refresh()
}
