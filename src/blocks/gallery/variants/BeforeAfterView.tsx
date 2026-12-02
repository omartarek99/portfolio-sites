import { pick, plainText } from '@/schemas/fields'
import { cn } from '@/lib/utils'
import { BeforeAfter, hasText, T } from '../../_shared'
import { GalleryShell, type GalleryVariantProps } from '../parts'

/** Before/after comparison sliders, one per pair (Blueprint). */
export function BeforeAfterView({ ctx, section, content }: GalleryVariantProps) {
  const alt = (value: Parameters<typeof pick>[0]) => plainText(pick(value, ctx.locale))
  return (
    <GalleryShell ctx={ctx} section={section} content={content}>
      {content.items.length > 0 ? (
        <div className={cn('grid gap-8 md:gap-10', content.items.length > 1 && 'md:grid-cols-2')}>
          {content.items.map((item, index) => {
            const path = `items.${index}`
            const before = item.image?.url
            const after = item.after?.url
            if (!(before && after)) return null
            return (
              <figure key={item.id} data-reveal className="min-w-0">
                                  <BeforeAfter
                    before={{ src: before, alt: alt(item.image?.alt) || alt(item.caption) }}
                    after={{ src: after, alt: alt(item.after?.alt) || alt(item.caption) }}
                    locale={ctx.locale}
                    dir={ctx.dir}
                    sizes={content.items.length > 1 ? '(min-width: 768px) 50vw, 100vw' : '100vw'}
                  />
                {hasText(ctx, item.caption) ? (
                  <figcaption className="mt-3">
                    <T ctx={ctx} path={`${path}.caption`} value={item.caption} as="span" className="site-small text-site-text font-medium" placeholder="Caption" />
                  </figcaption>
                ) : null}
              </figure>
            )
          })}
        </div>
      ) : null}
    </GalleryShell>
  )
}
