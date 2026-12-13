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
      <link rel="preload" href="/marina.webp" as="image" fetchPriority="high" />
      <link rel="preload" href="/rooms/A-lobby-main.webp" as="image" fetchPriority="low" />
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
