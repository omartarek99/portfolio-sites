// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UPLOAD_MAX_BYTES, UPLOAD_TYPES } from '@/lib/uploads'

// Stand-in for Vercel Blob: it hands the route's own guard the requested path, as the real one does,
// and returns whatever that guard allows.
const handleUpload = vi.fn()
vi.mock('@vercel/blob/client', () => ({ handleUpload: (options: unknown) => handleUpload(options) }))
const currentUser = vi.fn()
vi.mock('@/lib/portal/auth', () => ({ currentUser: () => currentUser() }))

import { POST } from '@/app/api/upload/route'

type Options = { body: { pathname: string }; onBeforeGenerateToken: (pathname: string) => Promise<unknown> }

const post = (body: string) =>
  POST(
    new Request('http://localhost/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    }),
  )

describe('POST /api/upload', () => {
  beforeEach(() => {
    handleUpload.mockReset()
    currentUser.mockResolvedValue({ id: 'u1', role: 'client' })
    handleUpload.mockImplementation(async ({ body, onBeforeGenerateToken }: Options) => ({
      type: 'blob.generate-client-token',
      token: await onBeforeGenerateToken(body.pathname),
    }))
  })

  it('only issues tokens for enquiry uploads, limited to the allowed types and size', async () => {
    const response = await post(JSON.stringify({ pathname: 'enquiries/brief.pdf' }))
    expect(response.status).toBe(200)
    const { token } = (await response.json()) as {
      token: { allowedContentTypes: string[]; maximumSizeInBytes: number; addRandomSuffix: boolean }
    }
    expect(token.allowedContentTypes).toEqual(UPLOAD_TYPES)
    expect(token.maximumSizeInBytes).toBe(UPLOAD_MAX_BYTES)
    expect(token.addRandomSuffix).toBe(true)
  })

  it('refuses a visitor who is not signed in', async () => {
    currentUser.mockResolvedValue(null)
    const response = await post(JSON.stringify({ pathname: 'enquiries/brief.pdf' }))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Sign in to upload files.' })
  })

  it('refuses any other folder, and says why', async () => {
    const response = await post(JSON.stringify({ pathname: 'elsewhere/x.png' }))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Uploads go to enquiries/ only.' })
  })

  it('keeps internal error text away from the caller', async () => {
    handleUpload.mockRejectedValueOnce(
      new Error('No token found. Set BLOB_READ_WRITE_TOKEN in the project settings'),
    )
    const response = await post(JSON.stringify({ pathname: 'enquiries/a.png' }))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Upload failed' })
  })

  it('does the same for a malformed body instead of echoing the parser error', async () => {
    const response = await post('not json')
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Upload failed' })
    expect(handleUpload).not.toHaveBeenCalled()
  })
})
