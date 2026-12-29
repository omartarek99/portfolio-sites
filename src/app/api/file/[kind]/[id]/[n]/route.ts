import { currentUser } from '@/lib/portal/auth'
import { db } from '@/lib/portal/db'
import { splitLinks } from '@/lib/portal/request'

/**
 * A file a customer sent, for the people allowed to see it: `/api/file/message/<id>/<n>` is the n-th
 * file of a chat message (the project's customer and the admin), `/api/file/lead/<id>/<n>` of a website
 * enquiry (the admin). Pages link here, never to storage, whose addresses work for anyone who has them.
 * The address fetched always comes from the database, never from the request.
 */
export async function GET(_: Request, { params }: { params: Promise<{ kind: string; id: string; n: string }> }) {
  const [{ kind, id, n }, user] = await Promise.all([params, currentUser()])
  // The same answer whether the file is missing or not theirs, so nothing can be probed.
  const no = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  if (!user) return no()
  const admin = user.role === 'admin'
  const sql = await db()
  const [row] =
    kind === 'message'
      ? await sql`select m.body from messages m join projects p on p.id = m.project_id
          where m.id = ${id} and (${admin} or p.client_id = ${user.id})`
      : kind === 'lead' && admin
        ? await sql`select details as body from leads where id = ${id}`
        : []
  // Links sit at the odd places of the split text.
  const url = row && /^\d{1,2}$/.test(n) ? splitLinks(row.body as string)[Number(n) * 2 + 1] : undefined
  if (!url) return no()
  const file = await fetch(url, { redirect: 'error', cache: 'no-store' }).catch(() => null)
  if (!file?.ok || !file.body) return no()

  const type = file.headers.get('content-type')?.split(';')[0] ?? ''
  // Pictures open in the browser; everything else downloads, so no file ever runs as a page of this site.
  const picture = /^image\/(png|jpeg|webp|gif|avif)$/.test(type)
  const name = encodeURIComponent(fileName(url))
  return new Response(file.body, {
    headers: {
      'Content-Type': picture ? type : 'application/octet-stream',
      'Content-Disposition': `${picture ? 'inline' : 'attachment'}; filename*=UTF-8''${name}`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}

function fileName(url: string): string {
  const last = url.split('/').pop() ?? 'file'
  try {
    return decodeURIComponent(last)
  } catch {
    return last
  }
}
