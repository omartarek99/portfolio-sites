/** Locale-neutral content: URLs, numbers, ids. All user-visible TEXT lives in i18n (`site` namespace). */

/** Override at build time with EXPO_PUBLIC_SITE_URL once the custom domain exists. */
export const SITE_URL = 'https://portfolio-site-ten-tau-45.vercel.app';

export const CONTACT = {
  /** wa.me number, digits only (verified from the live site) */
  whatsapp: '97477418054',
  email: 'omartarekesmat@gmail.com',
  tel: '+97477418054',
} as const;

/**
 * ASSUMPTION — confirm with Omar before launch (the plan asks for working hours + reply time on Contact).
 * Qatar works Sun–Thu; hours below are a placeholder.
 */
export const HOURS = { tz: 'Asia/Qatar', days: [0, 1, 2, 3, 4], from: '09:00', to: '18:00' } as const;

export type WorkCategory = 'websites' | 'videos' | 'presentations';

export interface WebsiteWork {
  id: 'anees' | 'datebook' | 'partscout' | 'dayslip' | 'skillsignal' | 'bozo';
  /** brand names are not translated; descriptions are (site:work.<id>) */
  name: { en: string; ar: string };
  url: string;
  image: string;
}

/** Real, shipped work — straight from the site's "Recent work" page. */
export const WEBSITES: readonly WebsiteWork[] = [
  { id: 'anees', name: { en: 'Anees', ar: 'أنيس' }, url: 'https://anees-qa.site/', image: `${SITE_URL}/showcase/anees.jpg` },
  { id: 'datebook', name: { en: 'Doha Datebook', ar: 'دفتر الدوحة' }, url: 'https://doha-datebook.vercel.app/', image: `${SITE_URL}/showcase/datebook.jpg` },
  { id: 'partscout', name: { en: 'PartScout', ar: 'PartScout' }, url: 'https://partscout-blond.vercel.app/#build', image: `${SITE_URL}/showcase/partscout.jpg` },
  { id: 'dayslip', name: { en: 'Dayslip', ar: 'Dayslip' }, url: 'https://dayslip-self.vercel.app/', image: `${SITE_URL}/showcase/dayslip.jpg` },
  { id: 'skillsignal', name: { en: 'SkillSignal', ar: 'SkillSignal' }, url: 'https://skillsignal-sigma.vercel.app/', image: `${SITE_URL}/showcase/skillsignal.jpg` },
  { id: 'bozo', name: { en: 'Bozo', ar: 'Bozo' }, url: 'https://bozo-seven.vercel.app/', image: `${SITE_URL}/showcase/bozo.jpg` },
];

export const EXPLAINER = {
  poster: `${SITE_URL}/showcase/explainer-poster.webp`,
  mp4: `${SITE_URL}/showcase-explainer.mp4`,
  webm: `${SITE_URL}/showcase-explainer.webm`,
} as const;

export const DECK = {
  slides: 10,
  slide: (n: number) => `${SITE_URL}/showcase/deck/slide-${String(n).padStart(2, '0')}.webp`,
  thumb: (n: number) => `${SITE_URL}/showcase/deck/thumb-${String(n).padStart(2, '0')}.webp`,
} as const;

/** "Fast by design" — PageSpeed Insights, desktop (the site's Services page shows the same report). */
export const PAGESPEED = {
  performance: 100,
  accessibility: 100,
  bestPractices: 100,
  seo: 100,
  reportUrl:
    'https://pagespeed.web.dev/analysis/https-portfolio-site-ten-tau-45-vercel-app/y4y91iyotw6dqbzourvb69?form_factor=desktop',
} as const;

/** One-time prices in Qatari riyals, per product (no monthly or yearly plans). Same as the site's /pricing page. */
export const PRICES = [
  { id: 'presentation', qar: 100 },
  { id: 'video', qar: 200 },
  { id: 'website', qar: 500 },
] as const;
export type PriceId = (typeof PRICES)[number]['id'];

/** The newest project: shown only as the glowing card on Home, not in Recent work (as on the site). */
export const NEWEST = {
  id: 'lusail',
  name: { en: 'Lusail Marina Twin Towers', ar: 'برجا مارينا لوسيل التوأم' },
  url: 'https://lusail-twin-towers.vercel.app/',
  image: `${SITE_URL}/showcase/lusail.jpg`,
} as const;

/** Service pages in the app (the plan's 4 cards). `brief` is the brief-form service each pre-selects. */
export const SERVICE_CARDS = [
  { slug: 'website', icon: 'globe', brief: 'website', weeks: [2, 4] },
  { slug: 'web-app', icon: 'layers', brief: 'website', weeks: [4, 10] },
  { slug: 'explainer-video', icon: 'film', brief: 'video', weeks: [1, 3] },
  { slug: 'presentation', icon: 'presentation', brief: 'presentation', weeks: [1, 2] },
] as const;
export type ServiceSlug = (typeof SERVICE_CARDS)[number]['slug'];

/** Deep links: https://<host>/p/AB12CD opens the project (App Links, autoVerify). */
export const DEEP_LINK = { scheme: 'vizo', host: 'vizo.qa', projectPath: (code: string) => `/p/${code}` } as const;
