import { cacheLife, cacheTag } from 'next/cache'
import { db } from '@/lib/portal/db'
import type { ShowcaseCategory } from '@/lib/portal/request'

/** Work the admin added from /dashboard/showcase, shown in Recent work next to the work kept in code. */
export type ShowcaseItem = {
  id: string
  category: ShowcaseCategory
  title: string
  body: string
  url: string
  image: string
  /** Every picture and video, cover first; older items have only `image`. */
  files: string[]
}

/** The stored JSON list of files, falling back to the cover for items added before files existed. */
export function filesOf(row: { image: string; files?: string | null }): string[] {
  try {
    const list = JSON.parse(row.files ?? '[]') as unknown
    if (Array.isArray(list) && list.length > 0) return list.filter((x): x is string => typeof x === 'string')
  } catch {}
  return [row.image]
}

export const SHOWCASE_TAG = 'showcase'

/**
 * Cached so the Services page stays fast; adding or deleting work refreshes it at once (`updateTag`).
 * With no database (a local copy without DATABASE_URL), or if it cannot be reached, Recent work
 * simply shows the work kept in code.
 */
export async function showcaseItems(): Promise<ShowcaseItem[]> {
  'use cache'
  cacheTag(SHOWCASE_TAG)
  cacheLife('hours')
  if (!process.env.DATABASE_URL) return []
  try {
    const sql = await db()
    const rows =
      (await sql`select id, category, title, body, url, image, files from showcase order by created desc`) as (Omit<
        ShowcaseItem,
        'files'
      > & { files: string })[]
    return rows.map((row) => ({ ...row, files: filesOf(row) }))
  } catch {
    return []
  }
}

/** Keys of built-in work the admin hid from Recent work. Cached and refreshed like the added work. */
export async function hiddenWork(): Promise<string[]> {
  'use cache'
  cacheTag(SHOWCASE_TAG)
  cacheLife('hours')
  if (!process.env.DATABASE_URL) return []
  try {
    const sql = await db()
    return ((await sql`select key from showcase_hidden`) as { key: string }[]).map((row) => row.key)
  } catch {
    return []
  }
}
