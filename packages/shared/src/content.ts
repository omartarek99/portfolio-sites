/** Locale-neutral content: URLs, numbers, ids. All user-visible TEXT lives in i18n (`site` namespace). */

/** Override at build time with EXPO_PUBLIC_SITE_URL once the custom domain exists. */
export const SITE_URL = 'https://viz0.vercel.app';

export const CONTACT = {
  /** wa.me number, digits only (verified from the live site) */
  whatsapp: '97477418054',
  email: 'omartarekesmat@gmail.com',
  tel: '+97477418054',
} as const;

export type WorkCategory = 'websites' | 'videos' | 'presentations';

export interface WebsiteWork {
  id: 'lusail' | 'dohaskyline' | 'anees' | 'datebook' | 'partscout' | 'dayslip' | 'skillsignal' | 'bozo';
  /** brand names are not translated; descriptions are (site:work.<id>) */
  name: { en: string; ar: string };
  url: string;
  image: string;
}

/** Real, shipped work — straight from the site's "Recent work" page. */
export const WEBSITES: readonly WebsiteWork[] = [
  { id: 'lusail', name: { en: 'Lusail Marina Twin Towers', ar: 'برجا مارينا لوسيل التوأم' }, url: 'https://lusail-twin-towers.vercel.app/', image: `${SITE_URL}/showcase/lusail.jpg` },
  { id: 'dohaskyline', name: { en: 'Doha Skyline', ar: 'أفق الدوحة' }, url: 'https://doha-skyline.vercel.app/', image: `${SITE_URL}/showcase/doha-skyline.jpg` },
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

/** "Fast by design" — PageSpeed Insights, desktop (the site's home page shows the same report). */
export const PAGESPEED = {
  performance: 100,
  accessibility: 100,
  bestPractices: 100,
  seo: 100,
  reportUrl:
    'https://pagespeed.web.dev/analysis/https-portfolio-site-ten-tau-45-vercel-app/y4y91iyotw6dqbzourvb69?form_factor=desktop',
} as const;

/** Price ranges in US dollars, same as the site's /pricing page: websites are paid once, maintenance monthly. `plus` = "and up", `featured` = the inverted card. */
export const PRICES = [
  {
    id: 'websites',
    monthly: false,
    plans: [
      { id: 'simple', min: 500, max: 1250, plus: false, featured: false },
      { id: 'business', min: 1750, max: 4000, plus: false, featured: true },
      { id: 'shop', min: 1900, max: 6000, plus: true, featured: false },
    ],
  },
  {
    id: 'maintenance',
    monthly: true,
    plans: [
      { id: 'basic', min: 60, max: 115, plus: false, featured: false },
      { id: 'business', min: 115, max: 290, plus: false, featured: true },
      { id: 'shop', min: 290, max: 700, plus: true, featured: false },
    ],
  },
] as const;

/** "$1,250" */
export const usd = (n: number) => `$${String(n).replace(/\B(?=(\d{3})+$)/g, ',')}`;

/** Wraps a price in a left-to-right isolate, so "$" and "+" never change sides inside Arabic text. */
export const isolate = (price: string) => `\u2066${price}\u2069`;

/** The site's "Purple Desert" still, behind Home's hero. */
export const DESERT = `${SITE_URL}/home/desert.webp`;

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
