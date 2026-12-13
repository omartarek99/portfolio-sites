import en from '@/data/i18n/en.json'
import ar from '@/data/i18n/ar.json'
import { useTour } from './store'
import type { Lang } from './urlSync'
export type Key = Exclude<keyof typeof en, 'needsReview'>
export const translate = (lang: Lang) => (key: Key) => (lang === 'ar' ? ar[key] : en[key])
export function useText() {
  const lang = useTour((s) => s.lang)
  return { t: translate(lang), lang }
}
