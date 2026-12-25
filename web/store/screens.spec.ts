/** Photographs the real app and the laptop's page for the Store pictures (pictures.spec.ts). */
import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { FakeAgent, context, session } from '../tests/e2e/fakeAgent.ts'
import { openTab } from '../tests/e2e/helpers.ts'
import { arenaScreen } from './arena.ts'
import { filmScreen, landscape, noteScreen, RIDGE, shelfScreen, slideScreen, TALK, TYPED } from './art.ts'
import { font, SCREENS } from './files.ts'

const PHONE = { width: 390, height: 844 }
const HOST = 'MY-LAPTOP'

test.beforeAll(() => {
  mkdirSync(SCREENS, { recursive: true })
})

async function laptop(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5 })
  return ctx.newPage()
}

async function draw(page: Page, html: string) {
  await page.setContent(html)
  await page.addStyleTag({ content: font() })
  await page.evaluate(() => document.fonts.load('600 20px Onest').then(() => document.fonts.ready))
}

/** A phone with the notch and home bar of a real one, so the app leaves room for them. */
async function phone(browser: Browser, agent: FakeAgent, options: { light?: boolean } = {}) {
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 44, bottom: 14 } })
  if (options.light === true) {
    await page.addInitScript(() => {
      localStorage.setItem('lapclicker.theme', 'light')
    })
  }
  agent.hostName = HOST
  await agent.install(page)
  await page.goto('/')
  await expect(page.getByRole('status').first()).toContainText(`Connected to ${HOST}`)
  return page
}

const shoot = async (page: Page, name: string) => {
  // The first round trips after a page load are slow; wait until the time shown is the usual one.
  await expect(page.getByRole('status').first()).toHaveText(/ \d ?ms$/, { timeout: 45_000 })
  // Springs settle.
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${SCREENS}/${name}.png` })
}

test('the laptop', async ({ browser }) => {
  const page = await laptop(browser)
  for (const [name, html] of [['film', filmScreen], ['shelf', shelfScreen], ['note', noteScreen], ['slide', slideScreen], ['arena', arenaScreen]] as const) {
    await draw(page, html)
    await page.screenshot({ path: `${SCREENS}/laptop-${name}.png` })
  }
  await page.context().close()
})

const example = 'https://example.com/'

/** A laptop with a film playing, six shortcuts and two scenes. */
async function filmNight(browser: Browser): Promise<FakeAgent> {
  const desk = await laptop(browser)
  await draw(desk, `<body style="margin:0"><div style="width:600px;height:600px">${landscape(RIDGE)}</div>`)
  const art = (await desk.screenshot({ type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: 600, height: 600 } })).toString('base64')
  await draw(desk, shelfScreen)
  const shelf = await desk.screenshot({ type: 'jpeg', quality: 92 })
  await desk.context().close()

  const agent = new FakeAgent({
    sessions: [session({ appId: 'player', appName: 'Media player', title: RIDGE.title, artist: 'Film night', artworkId: 'ridge', artwork: `data:image/jpeg;base64,${art}`, position: 2326, duration: 6120 })],
    context: null,
  })
  agent.frame = { jpeg: shelf, width: 1600, height: 900 }
  agent.shortcuts = [
    { id: 'films', name: 'Films', kind: 'url', url: example, icon: 'netflix' },
    { id: 'videos', name: 'Videos', kind: 'url', url: example, icon: 'youtube' },
    { id: 'music', name: 'Music', kind: 'url', url: example, icon: 'spotify' },
    { id: 'tv', name: 'Live TV', kind: 'url', url: example, icon: 'prime' },
    { id: 'notes', name: 'Notes', kind: 'app', app: 'notes', icon: null },
    { id: 'news', name: 'News', kind: 'url', url: example, icon: null },
  ]
  agent.scenes = [
    { id: 'movie-night', name: 'Movie night', steps: [{ type: 'launch.open', shortcutId: 'films' }, { type: 'volume.set', level: 60 }, { type: 'brightness.set', level: 40 }] },
    { id: 'morning', name: 'Morning news', steps: [{ type: 'launch.open', shortcutId: 'news' }, { type: 'volume.set', level: 25 }] },
    { id: 'focus', name: 'Quiet work', steps: [{ type: 'launch.open', shortcutId: 'notes' }, { type: 'volume.set', level: 10 }] },
  ]
  return agent
}

test('now playing and the trackpad', async ({ browser }) => {
  const page = await phone(browser, await filmNight(browser))
  await shoot(page, 'phone-media')
  await openTab(page, 'Trackpad')
  await shoot(page, 'phone-trackpad')
  await page.getByRole('radio', { name: 'Screen' }).click()
  await expect(page.getByRole('img', { name: 'Laptop screen' })).toBeVisible()
  await shoot(page, 'phone-screen')
  await page.context().close()
})

test('shortcuts and scenes', async ({ browser }) => {
  const page = await phone(browser, await filmNight(browser))
  await openTab(page, 'Launch')
  await shoot(page, 'phone-launch')
  await openTab(page, 'More')
  await page.getByRole('button', { name: 'Scenes' }).click()
  await shoot(page, 'phone-scenes')
  await page.context().close()
})

test('typing, in the light theme', async ({ browser }) => {
  const page = await phone(browser, await filmNight(browser), { light: true })
  await openTab(page, 'Keys')
  await page.getByPlaceholder('Type here').fill(TYPED)
  await shoot(page, 'phone-keys')
  await page.context().close()
})

test('slides', async ({ browser }) => {
  const agent = new FakeAgent({
    sessions: [],
    context: context({ app: 'Slides', processName: 'slides.exe', windowTitle: TALK, category: 'presentation', site: null }),
  })
  const page = await phone(browser, agent)
  await page.getByRole('button', { name: 'Switch', exact: true }).click()
  await page.getByRole('button', { name: 'Next slide' }).click()
  // Twelve minutes into the talk.
  await page.evaluate(() => {
    const now = Date.now.bind(Date)
    Date.now = () => now() + 754_000
  })
  await expect(page.getByRole('timer')).toHaveText(/^12:/)
  await shoot(page, 'phone-slides')
  await page.context().close()
})

/** Gamer mode is in the Android app only, so this one is that build, held sideways. */
test('gamer mode, moving and shooting', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 3, isMobile: true, hasTouch: true, baseURL: 'http://127.0.0.1:5184' })
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  const agent = new FakeAgent({ sessions: [], context: null })
  agent.hostName = HOST
  await agent.install(page)
  const id = 'a1b2c3d4e5f60718'
  const at = { agentId: id, name: HOST, host: '192.168.1.20', port: 7777, https: false }
  await page.addInitScript((laptop) => {
    window.__lapclickerBilling = { premium: true }
    window.__lapclickerFakeLaptops = [laptop]
    localStorage.setItem('lapclicker.dev-secure.laptops.v1', JSON.stringify({ laptops: [{ ...laptop, deviceId: 'fake', token: 'fake-token', lastUsedAt: 1 }], current: laptop.agentId }))
  }, at)
  await page.goto('/')
  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 20_000 })
  await openTab(page, 'More')
  await page.getByRole('button', { name: /^Gamer mode/ }).click()
  await page.setViewportSize({ width: PHONE.height, height: PHONE.width })
  await page.getByRole('button', { name: 'Start gamer mode' }).click()
  await page.getByLabel('Game', { exact: true }).selectOption('custom')
  const middle = async (target: Locator) => {
    const box = await target.boundingBox()
    if (box === null) throw new Error('not on screen')
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const shoot = page.getByRole('button', { name: /^Shoot/ })
  const stick = { ...(await middle(page.getByTestId('gamer-stick'))), id: 1 }
  const trigger = { ...(await middle(shoot)), id: 2 }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...stick, x: stick.x + 14, y: stick.y - 38 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...stick, x: stick.x + 14, y: stick.y - 38 }, trigger] })
  await expect(shoot).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${SCREENS}/phone-gamer.png` })
  await ctx.close()
})

test("the laptop's page with the code", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 880, height: 495 }, deviceScaleFactor: 2.7, colorScheme: 'dark' })
  const page = await ctx.newPage()
  const qr = readFileSync(new URL('./qr.svg', import.meta.url), 'utf8').replace(/<\?xml[^>]*>/, '')
  await page.route('**/desktop/api/state', async (route) => {
    const state = (await (await route.fetch()).json()) as { pairing: Record<string, unknown> } & Record<string, unknown>
    await route.fulfill({
      json: {
        ...state,
        hostName: HOST,
        firstRun: false,
        networkMoved: null,
        autostart: true,
        logsDir: 'C:\\Users\\you\\.lapclicker\\logs',
        pairing: { ...state.pairing, code: '482 915', secondsLeft: 540, qrSvg: qr, url: 'http://192.168.1.20:7777' },
        devices: [{ deviceId: 'a', name: 'My phone', role: 'owner', online: true, lastSeenAt: Date.now(), handlingMs: { p50: 3, p95: 8 } }],
        checklist: [],
      },
    })
  })
  await page.goto('http://127.0.0.1:7787/desktop')
  await expect(page.getByText(HOST)).toBeVisible()
  await expect(page.getByText('482 915')).toBeVisible()
  await page.screenshot({ path: `${SCREENS}/laptop-code.png` })
  await ctx.close()
})
