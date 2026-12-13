export default function sitemap() {
  const url = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  return [{ url }, { url: url + '/?lang=ar' }]
}
