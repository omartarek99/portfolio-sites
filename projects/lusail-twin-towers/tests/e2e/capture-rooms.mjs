import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import sharp from 'sharp'
const journey = JSON.parse(readFileSync('data/building.json', 'utf8')).journey
mkdirSync('public/rooms', { recursive: true })
const browser = await chromium.launch({
  channel: existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined,
  args: [
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
    '--use-gl=angle',
  ],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  page.on('pageerror', (e) => console.error(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
      console.error(m.text().substring(0, 1100))
  })
  await page.addInitScript(() => localStorage.setItem('marina.quality', 'low'))
  await page.goto(process.env.TEST_URL || 'http://127.0.0.1:3187', {
    waitUntil: 'domcontentloaded',
    timeout: 120000,
  })
  await page.locator('main[data-tour-ready=true]').waitFor({ timeout: 85000 })
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' })
  await page.locator('main[data-render=webgl]').waitFor({ timeout: 65000 })
  for (const [file, width, height] of [
    // Overscan along the unconstrained dimension of each opening lens.
    // CSS crops about the same optical centre used by the live camera.
    ['overview', 2340, 980],
    ['overview-tall', 1536, 1700],
    ['overview-small', 1080, 1728],
    ['overview-phone', 750, 1710],
  ]) {
    if (process.argv.length > 2 && !process.argv.includes(file)) continue
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(1200)
    const shot = await page.screenshot({
      style: '.viewport::before,.viewport > :not(.world){display:none!important}',
      timeout: 35000,
    })
    const { channels } = await sharp(shot).stats()
    if (channels.every((c) => c.stdev < 12)) throw Error('Empty render ' + file)
    await sharp(shot)
      .webp({ quality: 91 })
      .toFile('public/rooms/' + file + '.webp')
    console.log('Captured', file)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const tower of ['A', 'B']) {
    if (process.argv.length > 2 && !process.argv.slice(2).some((f) => f.startsWith(tower + '-')))
      continue
    await page.locator('.brand').click()
    await page.locator('.revealTitle').click()
    await page
      .locator('.switch')
      .getByText('Tower ' + tower)
      .click()
    await page.locator('main[data-render=webgl]').waitFor({ timeout: 65000 })
    for (const [index, { space }] of journey[tower].entries()) {
      const file = tower + '-' + space
      if (process.argv.length > 2 && !process.argv.includes(file)) continue
      await page.evaluate(
        (p) => window.scrollTo(0, p * (document.getElementById('travel').offsetHeight - innerHeight)),
        (index + 0.28) / journey[tower].length,
      )
      await page.locator('main[data-space="' + space + '"][data-tower="' + tower + '"]').waitFor()
      await page.waitForTimeout(890)
      const raw = await page.screenshot({
        style: '.viewport > :not(.world){display:none!important}',
        timeout: 30000,
      })
      const { channels } = await sharp(raw).stats()
      if (channels.every((c) => c.stdev < 12)) throw Error('Empty render ' + file)
      await sharp(raw)
        .webp({ quality: 86 })
        .toFile('public/rooms/' + file + '.webp')
      console.log('Captured', file)
    }
  }
} finally {
  await browser.close()
}
