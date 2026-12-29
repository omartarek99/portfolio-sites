import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/portal/auth'
import { isBot } from '@/lib/portal/bot'
import { db } from '@/lib/portal/db'
import { overLimit } from '@/lib/portal/limits'
import { SHOWCASE_MEDIA_TYPES, UPLOAD_MAX_BYTES, UPLOAD_TYPES } from '@/lib/uploads'

/** A refusal whose reason is safe, and useful, to show the caller. */
class UploadRejected extends Error {}

/**
 * Issues short-lived tokens so a client's or visitor's browser uploads request files (and the admin's
 * browser, showcase pictures)
 * straight to Vercel Blob (BLOB_READ_WRITE_TOKEN). The limits are enforced by Blob itself.
 */
export async function POST(request: Request): Promise<NextResponse> {
  if (await isBot()) return NextResponse.json({ error: 'Access denied' }, { status: 403 })
  try {
    const body = (await request.json()) as HandleUploadBody
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const user = await currentUser()
        if (!user) {
          // A visitor's request files: allowed while the site still takes visitor requests this hour.
          if (!pathname.startsWith('enquiries/')) throw new UploadRejected('Sign in to upload files.')
          // A few requests' worth of files each, so one visitor cannot use up the shared cap below.
          if (await overLimit('upload', 15, 60)) throw new UploadRejected('Too many requests right now. Try again later.')
          const sql = await db()
          // One cap on files, one on requests: a flood of files with no request behind them is stopped too.
          await sql`delete from upload_log where at < now() - interval '1 day'`
          const [counts] = (await sql`
            select (select count(*) from leads where created > now() - interval '1 hour')::int as leads,
                   (select count(*) from upload_log where at > now() - interval '1 hour')::int as files`) as {
            leads: number
            files: number
          }[]
          if (counts.leads >= 60 || counts.files >= 180) throw new UploadRejected('Too many requests right now. Try again later.')
          await sql`insert into upload_log default values`
          return {
            allowedContentTypes: UPLOAD_TYPES,
            maximumSizeInBytes: UPLOAD_MAX_BYTES,
            addRandomSuffix: true,
          }
        }
        // Showcase pictures appear on the public site, so only the admin may add them.
        if (pathname.startsWith('showcase/')) {
          if (user.role !== 'admin') throw new UploadRejected('Only the admin adds showcase pictures.')
          // Pictures and videos with no size limit of our own: the admin decides what Recent work shows.
          return { allowedContentTypes: SHOWCASE_MEDIA_TYPES, addRandomSuffix: true }
        }
        if (!pathname.startsWith('enquiries/')) throw new UploadRejected('Uploads go to enquiries/ only.')
        if (await overLimit('upload', 40, 60, user.id)) throw new UploadRejected('Too many requests right now. Try again later.')
        return {
          allowedContentTypes: UPLOAD_TYPES,
          maximumSizeInBytes: UPLOAD_MAX_BYTES,
          addRandomSuffix: true,
        }
      },
    })
    return NextResponse.json(result)
  } catch (error) {
    // Anything else (a malformed body, a storage error) stays on the server: its text can name internals.
    return NextResponse.json(
      { error: error instanceof UploadRejected ? error.message : 'Upload failed' },
      { status: 400 },
    )
  }
}
