import { getTranslations } from 'next-intl/server'

/**
 * Hand-picked client projects, shown under Websites in Recent work, each linking
 * straight to the real site. Add one: an entry here, a 1440×900
 * screenshot in public/showcase/, and its copy under
 * `showcase.featured.<key>` in both marketing.json files. Mark the newest with
 * `isNew`: it also gets the glowing card on the home page (`NewProjectSpotlight`);
 * in Recent work it is a card like the others.
 */
export const FEATURED: { key: string; url: string; image: string; isNew?: boolean }[] = [
  { key: 'lusail', url: 'https://lusail-twin-towers.vercel.app/', image: '/showcase/lusail.jpg', isNew: true },
  { key: 'dohaskyline', url: 'https://doha-skyline.vercel.app/', image: '/showcase/doha-skyline.jpg' },
  { key: 'anees', url: 'https://anees-qa.site/', image: '/showcase/anees.jpg' },
  { key: 'datebook', url: 'https://doha-datebook.vercel.app/', image: '/showcase/datebook.jpg' },
  { key: 'partscout', url: 'https://partscout-blond.vercel.app/#build', image: '/showcase/partscout.jpg' },
  { key: 'dayslip', url: 'https://dayslip-self.vercel.app/', image: '/showcase/dayslip.jpg' },
  { key: 'skillsignal', url: 'https://skillsignal-sigma.vercel.app/', image: '/showcase/skillsignal.jpg' },
  { key: 'bozo', url: 'https://bozo-seven.vercel.app/', image: '/showcase/bozo.jpg' },
]

/** The websites as carousel cards, newest first. */
export async function websiteProjects() {
  const t = await getTranslations('marketing')
  return FEATURED.map((p) => ({
    ...p,
    name: t(`showcase.featured.${p.key}.name`),
    body: t(`showcase.featured.${p.key}.body`),
    visit: t('showcase.featured.visit'),
  }))
}
