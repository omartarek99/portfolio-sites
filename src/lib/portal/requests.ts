'use server'

import { nanoid } from 'nanoid'
import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { localePath } from '@/components/marketing/site'
import { currentUser } from './auth'
import { db } from './db'
import { REQUEST_STATUSES, type RequestStatus } from './request'

/** Server actions of /dashboard/requests: the admin answers a customer's request and keeps private notes on it. */

const text = (form: FormData, key: string, max: number) =>
  String(form.get(key) ?? '')
    .trim()
    .slice(0, max)

async function admin() {
  const user = await currentUser()
  if (!user) redirect(localePath(await getLocale(), '/login'))
  if (user.role !== 'admin') notFound()
  return user
}

const refresh = () => {
  revalidatePath('/dashboard', 'layout')
  revalidatePath('/portal', 'layout')
}

/** Status (waiting, accepted, declined) and progress (0-100) in one save. */
export async function updateRequest(form: FormData) {
  await admin()
  const status = text(form, 'status', 10) as RequestStatus
  const progress = Math.round(Number(text(form, 'progress', 3)))
  if (!REQUEST_STATUSES.includes(status) || !Number.isFinite(progress)) return
  const sql = await db()
  await sql`update projects set status = ${status}, progress = ${Math.min(100, Math.max(0, progress))} where id = ${text(form, 'projectId', 40)}`
  refresh()
}

export async function addNote(form: FormData) {
  const user = await admin()
  const body = text(form, 'body', 2000)
  if (!body) return
  const sql = await db()
  await sql`
    insert into notes (id, project_id, author_id, body)
    select ${nanoid()}, id, ${user.id}, ${body} from projects where id = ${text(form, 'projectId', 40)}`
  refresh()
}

export async function deleteNote(form: FormData) {
  await admin()
  const sql = await db()
  await sql`delete from notes where id = ${text(form, 'noteId', 40)}`
  refresh()
}
