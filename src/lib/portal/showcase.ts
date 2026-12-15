'use server'

import { del } from '@vercel/blob'
import { nanoid } from 'nanoid'
import { revalidatePath, updateTag } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { localePath } from '@/components/marketing/site'
import { SHOWCASE_TAG } from '@/lib/showcase'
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
  const image = httpsUrl(text(form, 'image', 600))
  if (!SHOWCASE_CATEGORIES.includes(category) || !title) return { error: 'invalid' }
  if (url === null) return { error: 'link' }
  if (!image) return { error: 'image' }
  const sql = await db()
  await sql`insert into showcase (id, category, title, body, url, image) values (${nanoid()}, ${category}, ${title}, ${body}, ${url}, ${image})`
  refresh()
  return { added: (previous?.added ?? 0) + 1 }
}

export async function deleteShowcase(form: FormData) {
  await admin()
  const sql = await db()
  const [row] = (await sql`delete from showcase where id = ${text(form, 'id', 40)} returning image`) as {
    image: string
  }[]
  // A picture uploaded here is removed from storage too; a pasted address belongs to someone else.
  if (row && isShowcaseImage(row.image) && process.env.BLOB_READ_WRITE_TOKEN) {
    await del(row.image).catch(() => {})
  }
  refresh()
}
