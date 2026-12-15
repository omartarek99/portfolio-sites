/**
 * Raster photos only. Never `image/*`: Vercel Blob treats that as a wildcard,
 * which admits `image/svg+xml` — a scriptable format — onto public storage.
 * HEIC/HEIF stay in because they are the iPhone camera's default.
 */
const IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/heic',
  'image/heif',
]

/** Pictures for the public Recent work (/dashboard/showcase): formats every browser shows, so no HEIC. */
export const SHOWCASE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
/** Showcase files: those pictures plus videos. No size or count limit (large files upload in parts). */
export const SHOWCASE_MEDIA_TYPES = [...SHOWCASE_IMAGE_TYPES, 'video/mp4', 'video/webm', 'video/quicktime']
/** A showcase file that is a video, told by its extension (Blob keeps it after the random suffix). */
export const isVideoFile = (url: string) => /\.(mp4|webm|mov)$/i.test(new URL(url, 'https://x').pathname)

/** What a project request accepts (shared by the portal form and /api/upload). Isomorphic. */
export const UPLOAD_TYPES = [
  ...IMAGE_TYPES,
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]
/** For the file picker's `accept`: the same image types, so the picker never offers what the server refuses. */
export const UPLOAD_ACCEPT = [
  ...IMAGE_TYPES,
  '.heic',
  '.heif',
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
].join(',')
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024
export const UPLOAD_MAX_FILES = 3
