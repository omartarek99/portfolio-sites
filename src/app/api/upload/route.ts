import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/portal/auth'
import { isBot } from '@/lib/portal/bot'
import { db } from '@/lib/portal/db'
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
          const sql = await db()
          const [{ n }] =
            (await sql`select count(*)::int as n from leads where created > now() - interval '1 hour'`) as {
              n: number
            }[]
          if (n >= 20) throw new UploadRejected('Too many requests right now. Try again later.')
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
