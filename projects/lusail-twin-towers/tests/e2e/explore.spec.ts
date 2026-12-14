import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const log: string[] = []
  errors.set(page, log)
  page.on('pageerror', (e) => log.push(e.stack || e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
      log.push(m.text().slice(0, 350))
  })
})
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([])
})
async function open(page: Page, query = '') {
  await page.goto('/' + query, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('main')).toHaveAttribute('data-tour-ready', 'true')
  if (query)
    await expect(page.locator('main')).toHaveAttribute('data-render', 'webgl', { timeout: 40000 })
}
const mode = (page: Page, value: string) =>
  expect(page.locator('main')).toHaveAttribute('data-mode', value)
async function revealTitle(page: Page) {
  await expect(page.locator('main')).toHaveAttribute('data-intro', 'towers')
  await expect(page.locator('h1')).toBeHidden()
  await expect(page.locator('.actions')).toBeHidden()
  await page.getByRole('button', { name: 'Scroll to explore' }).click()
  await expect(page.locator('main')).toHaveAttribute('data-intro', 'title')
  await expect(page.locator('.hero h1')).toBeVisible()
}
test('title controls stay on screen through phone rotation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page)
  await revealTitle(page)
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.hero h1')).toBeInViewport({ ratio: 0.99 })
    await expect(page.locator('.hero .actions')).toBeInViewport({ ratio: 0.99 })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})
test('first wheel reveals the title, then lobby, directory, floor and exact return', async ({
  page,
}) => {
  await open(page)
  await expect(page.locator('h1')).toBeHidden()
  await page.mouse.wheel(0, 90)
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('h1')).toContainText('Lusail Marina')
  await page.getByRole('button', { name: 'Enter the towers', exact: true }).click()
  await expect(page.locator('main')).toHaveAttribute('data-space', 'lobby-main')
  await expect(page.locator('.roomName h2')).toHaveText('Main lobby')
  await expect(page.locator('main')).toHaveAttribute('data-render', 'webgl', { timeout: 40000 })
  const offset = await page.evaluate(() => window.scrollY)
  await page.getByRole('button', { name: 'All floors' }).click()
  await mode(page, 'explore')
  await page.getByRole('button', { name: 'Show exterior' }).click()
  await expect(page.locator('.towerLabel')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show floor stack' }).click()
  await page.locator('.towerLabel').filter({ hasText: 'Plan B' }).click()
  await mode(page, 'floor')
  await expect(page.locator('.floorHead')).toContainText('Plan B Cafe')
  await page.locator('.roomsOpen').click()
  await page.locator('dialog .results button').filter({ hasText: 'Plan B Cafe' }).click()
  await mode(page, 'room')
  await expect(page.locator('#roomName')).toHaveText('Plan B Cafe')
  await page.keyboard.press('Escape')
  await mode(page, 'floor')
  await page.keyboard.press('Escape')
  await mode(page, 'explore')
  await page.keyboard.press('Escape')
  await mode(page, 'cinematic')
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(offset, 0)
})
test('boardroom deep link, browser history, RTL and shortcuts', async ({ page }) => {
  await open(page, '?tower=A&floor=12&room=a12-boardroom')
  await expect(page.locator('#roomName')).toHaveText('Boardroom')
  await expect(page.locator('.panel')).toBeFocused()
  await expect(page.locator('.panel .external')).toHaveAttribute('rel', /noopener/)
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowDown')
  await expect(page).toHaveURL(/floor=11/)
  await page.locator('.lang').click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  expect((await page.locator('.index').boundingBox())!.x).toBeLessThan(170)
  await page.keyboard.press('t')
  await expect(page).toHaveURL(/tower=B/)
  await page.goBack()
  await expect(page).toHaveURL(/tower=A&floor=11/)
  await page.keyboard.press('p')
  await expect(page.locator('.plan svg')).toBeVisible()
})
test('search, Regus demo and visitor notes pins', async ({ page }) => {
  await open(page, '?tower=A&floor=6')
  await expect(page.locator('.notePin')).toHaveCount(0)
  await page.getByRole('button', { name: 'Visitor notes', exact: true }).click()
  await expect(page.locator('.notePin')).toHaveCount(4)
  await page.locator('.notePin').first().click()
  await expect(page.locator('dialog')).toContainText('conditions may have changed')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+k')
  await page.locator('dialog input').fill('boardroom')
  await page.keyboard.press('Enter')
  await expect(page.locator('#roomName')).toHaveText('Boardroom')
  await page.keyboard.press('Escape')
  await page.locator('button.demo').click()
  await expect(page).toHaveURL(/full=1/)
  await page.locator('.roomsOpen').click()
  await expect(page.locator('dialog')).toContainText('Full floor office')
})
test('mobile sheet and pinch', async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage()
  await open(p, '?tower=A&floor=20')
  await p.locator('.roomsOpen').tap()
  await p.locator('.results button').filter({ hasText: 'Plan B Cafe' }).tap()
  await expect(p.locator('.panel')).toBeVisible()
  await p.locator('.panel [aria-label=Close]').tap()
  await mode(p, 'floor')
  const client = await ctx.newCDPSession(p)
  for (const gap of [10, 20, 40, 55]) {
    await client.send('Input.dispatchTouchEvent', {
      type: gap === 10 ? 'touchStart' : 'touchMove',
      touchPoints: [
        { x: 185 - gap, y: 450, id: 0 },
        { x: 185 + gap, y: 450, id: 1 },
      ],
    })
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(p.locator('canvas')).toBeVisible()
  await ctx.close()
})
test('fallback shows a clickable plan when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (k: string, ...args: unknown[]) {
        return k === 'webgl2' ? null : Reflect.apply(get, this, [k, ...args])
      },
    })
  })
  await page.goto('/?tower=A&floor=30')
  await expect(page.locator('main')).toHaveAttribute('data-render', 'fallback')
  await page.locator('.plan text').filter({ hasText: '212 Cafe' }).click()
  await expect(page.locator('#roomName')).toHaveText('212 Cafe')
})
test('no serious axe findings on arrival or in a meeting room', async ({ page }) => {
  for (const url of [
    '',
    '?tower=A&floor=12&room=a12-boardroom',
    '?tower=B&floor=4&lang=ar',
    '?tower=A',
  ]) {
    await open(page, url)
    const scan = await new AxeBuilder({ page }).analyze()
    const serious = scan.violations
      .filter((v) => ['critical', 'serious'].includes(v.impact ?? ''))
      .map((v) => [v.id, v.nodes.slice(0, 4).map((n) => n.target)])
    expect.soft(serious).toEqual([])
  }
})
test('tour controls with smooth scrolling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  await revealTitle(page)
  await page.getByRole('button', { name: 'Play tour', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause tour' })).toBeVisible()
  await page.getByRole('button', { name: 'Pause tour' }).click()
  await expect(page.locator('main')).toHaveAttribute('data-render', 'webgl', { timeout: 40000 })
  await page.evaluate(() =>
    window.scrollTo(0, document.getElementById('travel')!.offsetHeight - innerHeight),
  )
  await expect(page.locator('main')).toHaveAttribute('data-space', 'cafe-212')
  await page.getByRole('button', { name: 'Explore floor' }).click()
  await expect(page).toHaveURL(/floor=30/)
  await page.locator('.switch').getByText('Overview').click()
  await expect(page.locator('.revealTitle')).toBeVisible()
})

test('scroll through unique interiors in either tower and reverse to the entrance', async ({ page }) => {
  await open(page)
  const main = page.locator('main')
  for (const [tower, rooms] of Object.entries({
    A: ['lobby-main', 'office-vip', 'business-lounge', 'boardroom', 'cafe-planb', 'cafe-212'],
    B: ['lobby-main', 'retail-unit', 'office-standard', 'office-vip'],
  })) {
    await revealTitle(page)
    await page
      .locator('.switch')
      .getByText('Tower ' + tower)
      .click()
    await expect(main).toHaveAttribute('data-tower', tower)
    await expect(main).toHaveAttribute('data-space', rooms[0])
    await expect(main).toHaveAttribute('data-render', 'webgl', { timeout: 40000 })
    for (let i = 0; i < rooms.length; i++) {
      await page.evaluate(
        (p) => window.scrollTo(0, p * (document.getElementById('travel')!.offsetHeight - innerHeight)),
        (i + 0.35) / rooms.length,
      )
      await expect(main).toHaveAttribute('data-space', rooms[i])
      await expect(page.locator('.roomCaption')).toHaveCount(1)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(page.locator('.revealTitle')).toBeVisible()
  }
})
test.describe('phone tour', () => {
  test.use({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'no-preference',
  })
  async function swipe(page: Page) {
    const client = await page.context().newCDPSession(page)
    for (const y of [520, 490, 450, 410, 370]) {
      await client.send('Input.dispatchTouchEvent', {
        type: y === 520 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x: 175, y }],
      })
    }
    await page.waitForTimeout(125)
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await client.detach()
  }
  test('a swipe reveals the title, the next swipe enters the lobby on a phone', async ({ page }) => {
    await open(page)
    const main = page.locator('main')
    await expect(page.locator('.hero')).toBeHidden()
    await swipe(page)
    await expect(main).toHaveAttribute('data-intro', 'title')
    await expect(page.locator('.hero h1')).toHaveCSS('opacity', '1')
    await expect(main).toHaveAttribute('data-chapter', '0')
    await swipe(page)
    await expect(main).toHaveAttribute('data-space', 'lobby-main')
    await expect(main).toHaveAttribute('data-render', 'webgl', { timeout: 40000 })
    const start = await page.evaluate(() => scrollY)
    await swipe(page)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(start + 35)
    await expect(page.locator('.sound,.transport,.progressNav,audio')).toHaveCount(0)
    await expect(page.locator('.tourToggle')).toBeVisible()
    await page.locator('.brand').tap()
    await expect(page.locator('.revealTitle')).toBeVisible()
  })
  test('a swipe from the orbit view enters Tower B on a phone', async ({ page }) => {
    await open(page, '?tower=B')
    await page.getByRole('button', { name: 'Show exterior' }).tap()
    await swipe(page)
    await mode(page, 'cinematic')
    await expect(page.locator('html')).toHaveAttribute('data-flight', 'inside')
    await expect(page.locator('main')).toHaveAttribute('data-tower', 'B')
    await expect(page.locator('main')).toHaveAttribute('data-space', 'lobby-main')
  })
})
test('room stills stay visible while scrolling without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (k: string, ...args: unknown[]) {
        return k === 'webgl2' ? null : Reflect.apply(get, this, [k, ...args])
      },
    })
  })
  await open(page)
  await revealTitle(page)
  await page.mouse.wheel(0, 94)
  await expect(page.locator('.roomStill')).toHaveCSS('background-image', /A-lobby-main.webp/)
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('.roomStill')).toHaveCSS('background-image', /A-office-vip.webp/)
  await page.getByRole('button', { name: 'Explore floor' }).click()
  await expect(page.locator('.plan svg')).toBeVisible()
})

test('moving the pointer over the towers keeps the façade still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  await expect(page.locator('main')).toHaveAttribute('data-render', 'webgl', { timeout: 40000 })
  await page.waitForTimeout(1100)
  const facade = () => page.screenshot({ clip: { x: 380, y: 175, width: 680, height: 380 } })
  const before = await facade()
  await page.mouse.move(510, 360, { steps: 8 })
  await page.mouse.move(995, 370, { steps: 10 })
  await page.waitForTimeout(500)
  expect((await facade()).equals(before)).toBe(true)
})

test('street life continues while the camera rests on the approach', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  await expect(page.locator('main')).toHaveAttribute('data-render', 'webgl', { timeout: 40000 })
  await page.locator('#travel').evaluate((el) => {
    window.scrollTo(0, 160 + ((el.clientHeight - innerHeight - 160) * 0.15) / 6)
  })
  await expect(page.locator('html')).toHaveAttribute('data-flight', 'approach')
  // Let the camera settle, then compare the carriageway on two frames.
  await page.waitForTimeout(3600)
  const road = () => page.screenshot({ clip: { x: 460, y: 635, width: 530, height: 195 } })
  const before = await road()
  await expect.poll(async () => (await road()).equals(before)).toBe(false)
  await expect(page.locator('html')).toHaveAttribute('data-flight', 'approach')
})

test('the live exterior travels through the door and back on the same canvas', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  const main = page.locator('main')
  const root = page.locator('html')
  await expect(main).toHaveAttribute('data-render', 'webgl', { timeout: 40000 })
  await expect(root).toHaveAttribute('data-flight', 'overview')
  const surface = await page.locator('.world canvas').elementHandle()
  await page.mouse.move(700, 440)
  await expect(page.locator('.hero')).toBeHidden()
  await page.mouse.wheel(0, 540)
  await expect(root).toHaveAttribute('data-flight', 'title')
  await expect(page.locator('.hero .actions')).toHaveCSS('opacity', '1')
  await expect(main).toHaveAttribute('data-chapter', '0')
  await page.mouse.wheel(0, 115)
  await expect(root).toHaveAttribute('data-flight', 'approach')
  await expect(page.locator('.cut,.transport,.sound,.progressNav,audio')).toHaveCount(0)
  await expect(page.locator('.towerArrival h2')).toBeVisible()
  await expect(page.locator('.towerArrival h2')).toHaveText('Tower A')
  await expect(page.locator('.towerArrival dd')).toHaveText(['34', '2', '6'])
  await page.mouse.wheel(0, 440)
  await expect(root).toHaveAttribute('data-flight', 'inside')
  await expect(page.locator('.towerArrival')).toBeHidden()
  await expect(page.locator('.roomName h2')).toHaveText('Main lobby')
  await expect(main).toHaveAttribute('data-render', 'webgl')
  await expect(main).toHaveAttribute('data-space', 'lobby-main')
  await expect(page.getByRole('button', { name: 'Explore floor' })).toBeVisible()
  await page.mouse.wheel(0, -460)
  await expect(root).toHaveAttribute('data-flight', 'approach')
  await page.mouse.wheel(0, -130)
  await expect(root).toHaveAttribute('data-flight', 'title')
  await page.mouse.wheel(0, -600)
  await expect(root).toHaveAttribute('data-flight', 'overview')
  expect(await surface?.evaluate((node) => node === document.querySelector('.world canvas'))).toBe(true)
})

test('a fast scroll between floors shows the ascent and the approach in both directions', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  const main = page.locator('main')
  await expect(main).toHaveAttribute('data-render', 'webgl', { timeout: 40000 })
  const travel = async (position: number) =>
    page.evaluate((pos) => {
      const length = document.getElementById('travel')!.offsetHeight - innerHeight - 160
      window.scrollTo(0, 160 + (length * pos) / 6)
    }, position)
  await travel(0.51)
  await expect(page.locator('html')).toHaveAttribute('data-flight', 'approach')
  await page.waitForTimeout(2000)
  await expect(page.locator('html')).toHaveAttribute('data-flight', 'approach')
  await expect(page.locator('html')).toHaveAttribute('data-flight', 'inside')
  await page.evaluate(() => {
    const root = document.documentElement
    const phases: string[] = []
    const observer = new MutationObserver(() => {
      phases.push(root.dataset.flight!)
      root.dataset.testTrip = phases.join(' ')
    })
    observer.observe(root, { attributes: true, attributeFilter: ['data-flight'] })
  })
  await travel(1.51)
  await expect(main).toHaveAttribute('data-space', 'office-vip')
  await expect(page.locator('html')).toHaveAttribute('data-test-trip', 'leaving approach inside')
  await travel(0.51)
  await expect(page.locator('html')).toHaveAttribute(
    'data-test-trip',
    'leaving approach inside approach leaving inside',
  )
  await expect(main).toHaveAttribute('data-space', 'lobby-main')
  await expect(main).toHaveAttribute('data-render', 'webgl')
})

test('a fractional pixel beyond the title stays on the title until the next scroll', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  await page.evaluate(() => {
    // Simulate device-pixel rounding only at the resting point.
    const read = Object.getOwnPropertyDescriptor(window, 'scrollY')!.get!
    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      get() {
        const y = read.call(window)
        return y === 160 ? 160.294 : y
      },
    })
    window.scrollTo(0, 160)
  })
  await expect(page.locator('main')).toHaveAttribute('data-intro', 'title')
  await page.mouse.wheel(0, 60)
  await expect(page.locator('html')).toHaveAttribute('data-flight', 'approach')
})

test('scroll from the last room into the photographs and back without losing the tour', async ({
  page,
}) => {
  await open(page)
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('main')).toHaveAttribute('data-intro', 'title')
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('main')).toHaveAttribute('data-space', 'lobby-main')
  await page.evaluate(() =>
    window.scrollTo(0, document.getElementById('travel')!.offsetHeight - innerHeight),
  )
  await expect(page.locator('main')).toHaveAttribute('data-space', 'cafe-212')
  await page.locator('.toGallery').click()
  await expect(page.locator('.marinaLead')).toBeInViewport()
  await page.locator('.photoStrip').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Next photo' }).click()
  await expect(page.locator('.marinaPhotos .photoTools span')).toHaveText('02 / 08')
  await page.locator('.photoStrip button[tabindex="0"]').click()
  await expect(page.locator('.photoViewer')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('.photoViewer img')).toHaveAttribute('src', '/marina/1.jpg')
  await page.keyboard.press('Escape')
  await page.getByText('Back to the towers').click()
  await expect(page.locator('.revealTitle')).toBeInViewport()
  await expect(page.locator('html')).toHaveAttribute('data-flight', 'overview')
})

test('downward wheel from an orbited Tower B enters its own lobby', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, '?tower=B')
  await page.getByRole('button', { name: 'Show exterior' }).click()
  await page.mouse.move(610, 363)
  await page.mouse.down()
  await page.mouse.move(715, 397, { steps: 8 })
  await page.mouse.up()
  await page.mouse.wheel(0, 104)
  await mode(page, 'cinematic')
  await expect(page.locator('main')).toHaveAttribute('data-tower', 'B')
  await expect(page.locator('html')).toHaveAttribute('data-flight', 'inside')
  await expect(page.locator('main')).toHaveAttribute('data-space', 'lobby-main')
})
