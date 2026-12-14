import { chromium } from '@playwright/test'
import { existsSync, mkdirSync } from 'node:fs'
const dest = 'test-results/previews'
mkdirSync(dest, { recursive: true })
const browser = await chromium.launch({
  channel: existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined,
  args: [
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
    '--use-gl=angle',
  ],
})
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce',
})
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 1100))
})
page.on('pageerror', (e) => console.log('Page error', e.message.slice(0, 700)))
page.on('response', (r) => {
  if (r.status() >= 400) console.log(r.status(), r.url().slice(0, 100))
})
if (process.env.TIER)
  await page.addInitScript((t) => localStorage.setItem('marina.quality', t), process.env.TIER)
const url = process.env.TEST_URL || 'http://127.0.0.1:3187'
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 135000 })
await page
  .locator('main[data-tour-ready=true]')
  .first()
  .waitFor({ timeout: 85000 })
  .catch(() => console.log('timeout', page.url()))
console.log('render', await page.locator('main').first().getAttribute('data-render', { timeout: 2000 }))
const shot = async (name, delay = 500) => {
  if (await page.locator('main[data-render=loading]').count()) {
    await page
      .locator('main[data-render=webgl], main[data-render=fallback]')
      .first()
      .waitFor({ timeout: 40000 })
  }
  await page.waitForTimeout(process.env.TIER ? 2800 : delay)
  await page.screenshot({ path: dest + '/' + name + '.png', timeout: 30000 })
  console.log('shot', name)
}
for (const part of process.argv.slice(2)) {
  if (part === 'hero') await shot('hero', 1650)
  else if (part === 'title') {
    await page.locator('.revealTitle').click()
    await shot('title', 1550)
  } else if (part === 'gallery' || part === 'details' || part === 'lead') {
    await page
      .locator(part === 'gallery' ? '.marinaPhotos' : part === 'lead' ? '.marinaLead' : '.marinaDetails')
      .evaluate((el) => el.scrollIntoView())
    await shot(part, 1300)
  } else if (part === 'towerA' || part === 'towerB') {
    if (await page.locator('.revealTitle').isVisible()) await page.locator('.revealTitle').click()
    await page
      .locator('.switch')
      .getByText('Tower ' + part.slice(-1))
      .click()
  } else if (part === 'arabic') {
    await page.locator('.lang').click()
    await shot('arabic')
  } else if (part === 'view') {
    await page.locator('.panel .secondaryBtn').click()
    await shot('view', 2200)
  } else if (part === 'mobile') {
    await page.setViewportSize({ width: 375, height: 812 })
    // The hero transitions for 700 ms when crossing the desktop breakpoint.
    await shot('mobile', 1250)
  } else if (part === 'desktop') await page.setViewportSize({ width: 1366, height: 768 })
  else if (part[0] === '#') {
    await page.evaluate(
      (p) => scrollTo(0, p * (document.getElementById('travel').offsetHeight - innerHeight)),
      Number(part.slice(1)),
    )
    await shot('stop' + part.slice(1), 1500)
  } else if (part.startsWith('size')) {
    const [width, height] = part.slice(4).split('x').map(Number)
    await page.setViewportSize({ width, height })
    await shot(part)
  } else {
    const [name, search] = part.split('?')
    await page.evaluate((q) => {
      history.pushState({}, '', q ? '/?' + q : '/')
      dispatchEvent(new PopStateEvent('popstate'))
    }, search)
    await shot(name, 1600)
  }
}
await browser.close()
