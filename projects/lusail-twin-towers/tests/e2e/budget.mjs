// Run against a NEXT_PUBLIC_RENDER_STATS=1 build with a Chromium browser.
import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel: existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'chrome' : undefined,
  args: [
    '--use-angle=swiftshader',
    '--use-gl=angle',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
})
try {
  const p = await browser.newPage({ viewport: { width: 900, height: 700 }, reducedMotion: 'reduce' })
  await p.addInitScript(() => localStorage.setItem('marina.quality', 'low'))
  const client = await p.context().newCDPSession(p)
  await p.goto((process.env.TEST_URL || 'http://127.0.0.1:3187') + '/?tower=A&floor=6', {
    waitUntil: 'networkidle',
  })
  await p.locator('canvas[data-render-info]').waitFor()
  const collect = async () => {
    await p.waitForTimeout(300)
    await client.send('HeapProfiler.collectGarbage')
    const { usedSize } = await client.send('Runtime.getHeapUsage')
    return { bytes: usedSize, ...JSON.parse(await p.locator('canvas').getAttribute('data-render-info')) }
  }
  const visit = async (level) => {
    await p.locator('[data-level="' + level + '"]').click()
    await p.waitForURL('**/*floor=' + level)
    await p.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))),
        ),
    )
  }
  for (const n of [11, 12, 20, 30, 6]) await visit(n)
  const before = await collect()
  let floor12
  for (let n = 1; n <= 30; n++) {
    await visit(n)
    if (n === 12) floor12 = await collect()
  }
  await visit(6)
  const after = await collect()
  console.log(
    JSON.stringify({ before, floor12, after, heapGrowth: after.bytes / before.bytes - 1 }, null, 2),
  )
  assert(floor12.calls > 0 && floor12.calls < 60)
  assert(floor12.triangles < 300000)
  assert(after.bytes < before.bytes * 1.1)
  assert(after.geometries <= before.geometries + 2)
} finally {
  await browser.close()
}
