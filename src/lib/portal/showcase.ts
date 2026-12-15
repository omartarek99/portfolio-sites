'use server'

import { del } from '@vercel/blob'
import { nanoid } from 'nanoid'
import { revalidatePath, updateTag } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { localePath } from '@/components/marketing/site'
import { filesOf, SHOWCASE_TAG } from '@/lib/showcase'
import { fileKind } from '@/lib/uploads'
import { currentUser } from './auth'
import { db } from './db'
import { isShowcaseImage, SHOWCASE_CATEGORIES, type ShowcaseCategory } from './request'

/** Server actions of /dashboard/showcase. What they add appears on the public site, so only the admin may call them. */

const text = (form: FormData, key: string, max: number) =>
  String(form.get(key) ?? '')
    .trim()
    .slice(0, max)

/** An https address, or '' for none. Anything else (javascript:, http:, a typo) is refused. */
function httpsUrl(value: string): string | null {
  if (!value) return ''
  try {
    return new URL(value).protocol === 'https:' && value.length <= 500 ? value : null
  } catch {
    return null
  }
}

async function admin() {
  const user = await currentUser()
  if (!user) redirect(localePath(await getLocale(), '/login'))
  if (user.role !== 'admin') notFound()
  return user
}

const refresh = () => {
  updateTag(SHOWCASE_TAG)
  revalidatePath('/dashboard/showcase', 'layout')
}

export type ShowcaseState = { error?: 'invalid' | 'image' | 'link'; added?: number } | undefined

export async function addShowcase(previous: ShowcaseState, form: FormData): Promise<ShowcaseState> {
  await admin()
  const category = text(form, 'category', 20) as ShowcaseCategory
  const title = text(form, 'title', 80)
  const body = text(form, 'body', 300)
  const url = httpsUrl(text(form, 'url', 600))
  // Uploaded files (any number, pictures and videos) or one pasted picture address when there is no storage.
  const uploaded = form.getAll('files').map(String).filter(isShowcaseImage)
  const pasted = httpsUrl(text(form, 'image', 600))
  const files = uploaded.length > 0 ? uploaded : pasted ? [pasted] : []
  if (!SHOWCASE_CATEGORIES.includes(category) || !title) return { error: 'invalid' }
  if (url === null) return { error: 'link' }
  if (files.length === 0) return { error: 'image' }
  // The cover is the first picture, or the first file when there is no picture (a video or a presentation).
  const image = files.find((file) => fileKind(file) === 'image') ?? files[0]!
  const sql = await db()
  await sql`insert into showcase (id, category, title, body, url, image, files) values (${nanoid()}, ${category}, ${title}, ${body}, ${url}, ${image}, ${JSON.stringify(files)})`
  refresh()
  return { added: (previous?.added ?? 0) + 1 }
}

export async function deleteShowcase(form: FormData) {
  await admin()
  const sql = await db()
  const [row] =
    (await sql`delete from showcase where id = ${text(form, 'id', 40)} returning image, files`) as {
      image: string
      files: string
    }[]
  // Files uploaded here are removed from storage too; a pasted address belongs to someone else.
  const mine = row ? filesOf(row).filter(isShowcaseImage) : []
  if (mine.length > 0 && process.env.BLOB_READ_WRITE_TOKEN) await del(mine).catch(() => {})
  refresh()
}

/** Hides a piece of built-in work from Recent work, or shows it again (`hide` = '1' or '0'). */
export async function setBuiltInHidden(form: FormData) {
  await admin()
  const key = text(form, 'key', 60)
  if (!key) return
  const sql = await db()
  if (form.get('hide') === '1')
    await sql`insert into showcase_hidden (key) values (${key}) on conflict do nothing`
  else await sql`delete from showcase_hidden where key = ${key}`
  refresh()
}
