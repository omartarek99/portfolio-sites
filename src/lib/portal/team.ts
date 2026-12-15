'use server'

import { nanoid } from 'nanoid'
import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { localePath } from '@/components/marketing/site'
import { currentUser } from './auth'
import { db, isStaff, TASK_STATUSES, type TaskStatus, type User } from './db'

/** Server actions of the team dashboard (/dashboard). Only the admin and team members may call them. */

const text = (form: FormData, key: string, max: number) =>
  String(form.get(key) ?? '')
    .trim()
    .slice(0, max)
const refresh = () => revalidatePath('/dashboard', 'layout')

async function staff(): Promise<User> {
  const user = await currentUser()
  if (!user) redirect(localePath(await getLocale(), '/login'))
  if (!isStaff(user)) notFound()
  return user
}

export async function addTask(form: FormData) {
  const user = await staff()
  const title = text(form, 'title', 120)
  if (!title) return
  const due = text(form, 'due', 10)
  const sql = await db()
  // The assignee must be on the team and the project must exist; anything else is stored as empty.
  await sql`
    insert into tasks (id, title, detail, assignee_id, project_id, due, created_by)
    values (
      ${nanoid()}, ${title}, ${text(form, 'detail', 600)},
      (select id from users where id = ${text(form, 'assigneeId', 40) || null} and role in ('admin', 'team')),
      (select id from projects where id = ${text(form, 'projectId', 40) || null}),
      ${/^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null}::date,
      ${user.id}
    )`
  refresh()
}

export async function moveTask(form: FormData) {
  await staff()
  const status = text(form, 'status', 10) as TaskStatus
  if (!TASK_STATUSES.includes(status)) return
  const sql = await db()
  await sql`update tasks set status = ${status}, updated = now() where id = ${text(form, 'taskId', 40)}`
  refresh()
}

/** The admin deletes any task; a team member only the ones they created. */
export async function deleteTask(form: FormData) {
  const user = await staff()
  const sql = await db()
  await sql`delete from tasks where id = ${text(form, 'taskId', 40)} and (${user.role === 'admin'} or created_by = ${user.id})`
  refresh()
}

/**
 * The admin makes a registered account an admin too. Not undone in the app (an admin account never
 * changes there), so the dashboard asks first. The admin role is never granted any other way.
 */
export async function makeAdmin(form: FormData) {
  const user = await staff()
  if (user.role !== 'admin') notFound()
  const sql = await db()
  await sql`update users set role = 'admin' where id = ${text(form, 'userId', 40)} and role in ('team', 'client')`
  refresh()
}

/** The admin moves a registered account onto the team ('team') or off it ('client'). Admin accounts never change. */
export async function setTeamRole(form: FormData) {
  const user = await staff()
  if (user.role !== 'admin') notFound()
  const role = text(form, 'role', 10)
  if (role !== 'team' && role !== 'client') return
  const sql = await db()
  await sql`update users set role = ${role} where id = ${text(form, 'userId', 40)} and role in ('team', 'client') and id <> ${user.id}`
  refresh()
}
