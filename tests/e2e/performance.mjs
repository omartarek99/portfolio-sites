import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

// Run with a production server. Count browser work rather than comparing
// FPS on devices with different GPUs or on a software renderer.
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
  const page = await browser.newPage({
    viewport: { width: 900, height: 700 },
    reducedMotion: 'no-preference',
  })
  await page.addInitScript(() => {
    localStorage.setItem('marina.quality', 'low')
    const stats = (window.work = { draws: 0, callbacks: 0 })
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) =>
      raf((ms) => {
        stats.callbacks++
        fn(ms)
      })
    const gl = WebGL2RenderingContext.prototype
    for (const key of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = gl[key]
      gl[key] = function (...args) {
        stats.draws++
        return Reflect.apply(draw, this, args)
      }
    }
  })
  await page.goto(process.env.TEST_URL || 'http://127.0.0.1:3187', { timeout: 90000 })
  await page.locator('main[data-render=webgl]').waitFor({ timeout: 60000 })
  await page.waitForTimeout(1200)
  const first = await page.evaluate(() => {
    const assets = performance.getEntriesByType('resource')
    return {
      resourceBytes: assets.reduce((sum, r) => sum + r.encodedBodySize, 0),
      scriptBytes: assets
        .filter((r) => r.name.includes('.js'))
        .reduce((sum, r) => sum + r.encodedBodySize, 0),
      images: assets
        .filter((r) => r.name.match(/\.(hdr|webp|jpg)$/))
        .map((r) => [r.name.split('/').pop(), r.encodedBodySize]),
    }
  })
  const stats = () => page.evaluate(() => ({ ...window.work }))
  const idle = await stats()
  await page.waitForTimeout(1000)
  const atRest = await stats()
  await page.locator('.marinaLead').evaluate((el) => el.scrollIntoView())
  await page.waitForTimeout(1800)
  await page.locator('.marinaPhotos').scrollIntoViewIfNeeded()
  await page.waitForTimeout(1000)
  const start = await stats()
  for (let i = 0; i < 6; i++) {
    await page.evaluate((i) => window.scrollBy(0, i % 2 ? 32 : -32), i)
    await page.waitForTimeout(150)
  }
  await page.waitForTimeout(500)
  const end = await stats()
  const report = {
    ...first,
    idleCallbacks: atRest.callbacks - idle.callbacks,
    idleDraws: atRest.draws - idle.draws,
    galleryDraws: end.draws - start.draws,
  }
  console.log(JSON.stringify(report))
  if (process.argv.includes('--check')) {
    assert(report.resourceBytes < 1_500_000, 'Opening resources exceeded the 1.5 MB budget')
    assert(report.images.some(([file]) => file === 'reflections.webp'))
    assert(report.idleCallbacks < 10, 'Check for a continuous animation loop')
    assert.equal(report.galleryDraws, 0)
    assert.equal(report.idleDraws, 0)
    assert(report.images.every(([file]) => !file.endsWith('.hdr')))
  }
} finally {
  await browser.close()
}
