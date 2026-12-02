import type { ReactNode } from 'react'
import { postHref } from '@/lib/links'
import { cn } from '@/lib/utils'
import { A, formatDate, Img, placeholderArt, T } from '../../_shared'
import type { BlockContext, PostSummary } from '../../types'

export interface PostsProps {
  ctx: BlockContext
  posts: PostSummary[]
}

/**
 * Posts are edited in the blog editor, not on this canvas: render their text and
 * covers through the kit in a non-editor context so they are never inline-editable.
 */

export function PostLink({ ctx, post, className, children }: { ctx: BlockContext; post: PostSummary; className?: string; children: ReactNode }) {
  return (
    <A ctx={ctx} link={{ type: 'url', value: postHref(ctx.site, post.slug) }} className={className}>
      {children}
    </A>
  )
}

export function PostTitle({ ctx, post, className }: { ctx: BlockContext; post: PostSummary; className?: string }) {
  return <T ctx={ctx} path="" value={post.title} as="h3" className={className} />
}

export function PostExcerpt({ ctx, post, className }: { ctx: BlockContext; post: PostSummary; className?: string }) {
  return <T ctx={ctx} path="" value={post.excerpt} as="p" className={cn('site-muted', className)} />
}

export function PostDate({ ctx, post, className }: { ctx: BlockContext; post: PostSummary; className?: string }) {
  const label = post.publishedAt ? formatDate(ctx.locale, post.publishedAt, { year: 'numeric', month: 'short', day: 'numeric' }) : ''
  if (!label) return null
  return (
    <time dateTime={post.publishedAt} className={cn('site-small site-muted tabular-nums', className)}>
      {label}
    </time>
  )
}

/** Cover image, or deterministic placeholder art so a grid never collapses. */
export function PostCover({ ctx, post, sizes, className }: { ctx: BlockContext; post: PostSummary; sizes: string; className?: string }) {
  return (
    <div className={cn('site-media', className)}>
      <Img
        ctx={ctx}
        path=""
        value={{ url: post.coverUrl || placeholderArt(post.id, 'cover') }}
        sizes={sizes}
        maxWidth={1200}
        decorative
        className="transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
      />
    </div>
  )
}

