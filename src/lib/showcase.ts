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
    return (await sql`select id, category, title, body, url, image from showcase order by created desc`) as ShowcaseItem[]
  } catch {
    return []
  }
}
