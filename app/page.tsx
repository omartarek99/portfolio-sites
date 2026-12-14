import { building, levels } from '@/lib/building'
import Shell from '@/components/ui/Shell'
import en from '@/data/i18n/en.json'
export default function Page() {
  const place = {
    '@context': 'https://schema.org',
    '@type': 'Place',
    name: building.name.en,
    geo: {
      '@type': 'GeoCoordinates',
      latitude: building.location.lat,
      longitude: building.location.lng,
    },
  }
  return (
    <>
      <link
        rel="preload"
        href="/rooms/overview.webp"
        as="image"
        media="(min-width: 761px) and (aspect-ratio > 56/31)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        href="/rooms/overview-tall.webp"
        as="image"
        media="(min-width: 761px) and (9/10 < aspect-ratio <= 56/31)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        href="/rooms/overview-phone.webp"
        as="image"
        media="(max-aspect-ratio: 166/265)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        href="/rooms/overview-small.webp"
        as="image"
        media="(max-width: 760px) and (aspect-ratio > 166/265), (166/265 < aspect-ratio <= 9/10)"
        fetchPriority="high"
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(place).replaceAll('<', '\\u003c') }}
      />
      <Shell />
      <noscript>
        <style>{'.viewport,#travel{display:none}'}</style>
        <article className="plain">
          <h1>{en.name}</h1>
          <p>{en.subtitle}</p>
          {building.towers.map((v) => (
            <section key={v.id}>
              <h2>{v.label.en}</h2>
              {levels[v.id].map((f) => (
                <p key={f.id}>
                  {f.level} · {f.label.en}
                </p>
              ))}
            </section>
          ))}
          <p>{en.disclaimer}</p>
        </article>
      </noscript>
    </>
  )
}
