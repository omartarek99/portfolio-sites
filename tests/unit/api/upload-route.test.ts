// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fileKind, SHOWCASE_MEDIA_TYPES, UPLOAD_MAX_BYTES, UPLOAD_TYPES } from '@/lib/uploads'

// Stand-in for Vercel Blob: it hands the route's own guard the requested path, as the real one does,
// and returns whatever that guard allows.
const handleUpload = vi.fn()
vi.mock('@vercel/blob/client', () => ({ handleUpload: (options: unknown) => handleUpload(options) }))
const currentUser = vi.fn()
vi.mock('@/lib/portal/auth', () => ({ currentUser: () => currentUser() }))
// Visitor requests in the last hour, as the database would count them.
let recentLeads = 0
let recentFiles = 0
vi.mock('@/lib/portal/db', () => ({
  db: async () => async () => [{ n: recentLeads, leads: recentLeads, files: recentFiles }],
}))

// The per-visitor cap has its own tests (portal-attacks); here it is simply over or not.
let over = false
vi.mock('@/lib/portal/limits', () => ({ overLimit: async () => over }))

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
    recentLeads = 0
    recentFiles = 0
    over = false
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

  it('lets the admin upload showcase pictures and videos with no size limit', async () => {
    currentUser.mockResolvedValue({ id: 'a1', role: 'admin' })
    const response = await post(JSON.stringify({ pathname: 'showcase/tour.mp4' }))
    expect(response.status).toBe(200)
    const { token } = (await response.json()) as {
      token: { allowedContentTypes: string[]; maximumSizeInBytes?: number }
    }
    expect(token.allowedContentTypes).toEqual(SHOWCASE_MEDIA_TYPES)
    expect(token.allowedContentTypes).toContain('video/mp4')
    expect(token.allowedContentTypes).not.toContain('image/svg+xml')
    expect(token.maximumSizeInBytes).toBeUndefined()
  })

  it('refuses showcase uploads from anyone but the admin', async () => {
    const response = await post(JSON.stringify({ pathname: 'showcase/a.png' }))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Only the admin adds showcase pictures.' })
  })

  it('tells pictures, videos and presentations apart by extension, after the random suffix', () => {
    const at = (name: string) => `https://x.public.blob.vercel-storage.com/showcase/${name}`
    expect(fileKind(at('tour-AbC123.mp4'))).toBe('video')
    expect(fileKind(at('clip-AbC123.MOV'))).toBe('video')
    expect(fileKind(at('shot-AbC123.webp'))).toBe('image')
    expect(fileKind(at('pitch-AbC123.pdf'))).toBe('pdf')
    expect(fileKind(at('deck-AbC123.pptx'))).toBe('slides')
  })

  it('accepts PDF and PowerPoint presentations in the showcase', () => {
    expect(SHOWCASE_MEDIA_TYPES).toContain('application/pdf')
    expect(SHOWCASE_MEDIA_TYPES).toContain(
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    )
  })

  it('lets a visitor upload request files, with the same types and size limit', async () => {
    currentUser.mockResolvedValue(null)
    recentLeads = 0
    const response = await post(JSON.stringify({ pathname: 'enquiries/brief.pdf' }))
    expect(response.status).toBe(200)
    const { token } = (await response.json()) as {
      token: { allowedContentTypes: string[]; maximumSizeInBytes: number }
    }
    expect(token.allowedContentTypes).toEqual(UPLOAD_TYPES)
    expect(token.maximumSizeInBytes).toBe(UPLOAD_MAX_BYTES)
  })

  it('stops one visitor, or one account, that uploads too much', async () => {
    over = true
    for (const user of [null, { id: 'u1', role: 'client' }]) {
      currentUser.mockResolvedValue(user)
      const response = await post(JSON.stringify({ pathname: 'enquiries/brief.pdf' }))
      expect(await response.json()).toEqual({ error: 'Too many requests right now. Try again later.' })
    }
  })

  it('stops visitor uploads once the hourly request cap is reached', async () => {
    currentUser.mockResolvedValue(null)
    recentLeads = 60
    const response = await post(JSON.stringify({ pathname: 'enquiries/brief.pdf' }))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Too many requests right now. Try again later.' })
  })

  it('stops visitor uploads once the hourly file cap is reached, even with no requests', async () => {
    currentUser.mockResolvedValue(null)
    recentFiles = 180
    const response = await post(JSON.stringify({ pathname: 'enquiries/brief.pdf' }))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Too many requests right now. Try again later.' })
  })

  it('refuses a visitor anywhere but enquiries/', async () => {
    currentUser.mockResolvedValue(null)
    const response = await post(JSON.stringify({ pathname: 'showcase/a.png' }))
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
