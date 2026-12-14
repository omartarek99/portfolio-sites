import { siteUrl } from '@/lib/siteUrl'

export default function sitemap() {
  const url = siteUrl
  return [{ url }, { url: url + '/?lang=ar' }]
}
