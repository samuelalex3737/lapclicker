/**
 * The Android app's build (vite --mode android) in Chromium. Its native parts are stood in
 * for: discovery reports `window.__lapclickerFakeLaptops`, secure storage is localStorage, and
 * AdMob is a recorder (`window.__lapclickerAds`). The laptop is the scripted FakeAgent.
 */
import { expect, test, type Page } from '@playwright/test'
import { FakeAgent, context, session } from './fakeAgent.ts'
import { offCentre } from './centering.ts'
import { expectTapTargets } from './helpers.ts'

const LAPTOP_ID = 'a1b2c3d4e5f60718'
const HOME = { agentId: LAPTOP_ID, name: 'TEST-LAPTOP', host: '192.168.1.33', port: 7777, https: false }

interface AdCall {
  kind: string
  place?: string
}

async function announce(page: Page, laptops: object[]) {
  await page.addInitScript((list) => {
    window.__lapclickerFakeLaptops = list as NonNullable<typeof window.__lapclickerFakeLaptops>
  }, laptops)
}

async function savedLaptop(page: Page, host: string) {
  await page.addInitScript(
    ({ id, at }) => {
      const book = {
        laptops: [{ agentId: id, name: 'TEST-LAPTOP', host: at, port: 7777, https: false, deviceId: 'fake', token: 'saved-secret-token', lastUsedAt: 1 }],
        current: id,
      }
      if (localStorage.getItem('lapclicker.dev-secure.laptops.v1') === null) {
        localStorage.setItem('lapclicker.dev-secure.laptops.v1', JSON.stringify(book))
      }
    },
    { id: LAPTOP_ID, at: host },
  )
}

function adCalls(page: Page): Promise<AdCall[]> {
  return page.evaluate(() => window.__lapclickerAds ?? [])
}

async function tab(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name }).click()
}

test('first start: finds the laptop on the Wi-Fi, pairs by code, then one full-screen ad', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [session()], context: context(), seedBrowserPairing: false })
  await agent.install(page)
  await announce(page, [HOME])
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Choose a laptop' })).toBeVisible()
  // No ad before the person has even paired.
  expect((await adCalls(page)).filter((c) => c.kind === 'interstitial')).toEqual([])
  await page.getByRole('button', { name: /TEST-LAPTOP.*Tap to pair/ }).click()
  await expect(page.getByRole('heading', { name: 'Pair with TEST-LAPTOP' })).toBeVisible()
  await page.getByPlaceholder('000000').fill('123456')
  await page.getByRole('button', { name: 'Pair', exact: true }).click()

  await expect(page.getByRole('status').first()).toContainText('Connected to ')
  expect(agent.urls[0]).toBe('ws://192.168.1.33:7777/ws')
  expect(agent.sent.find((m) => m.type === 'auth.pair')?.payload).toMatchObject({ code: '123456' })
  await expect.poll(async () => (await adCalls(page)).filter((c) => c.kind === 'interstitial')).toEqual([
    { kind: 'interstitial' },
  ])
  // Saved under the laptop's id, for next time.
  const saved = await page.evaluate(() => localStorage.getItem('lapclicker.dev-secure.laptops.v1'))
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ current: LAPTOP_ID, laptops: [{ agentId: LAPTOP_ID, token: 'token-from-pairing' }] })
})

test('a saved laptop at a new address: reconnects there with a proof, never the token', async ({ page }) => {
  const agent = new FakeAgent({
    sessions: [session()],
    context: context(),
    seedBrowserPairing: false,
    unreachable: (url) => url.includes('192.168.1.33'),
  })
  await agent.install(page)
  await savedLaptop(page, '192.168.1.33')
  // The router gave the laptop a new address; it announces itself there.
  await announce(page, [{ ...HOME, host: '172.20.64.133' }])
  await page.goto('/')

  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 15_000 })
  expect(agent.urls).toContain('ws://172.20.64.133:7777/ws')
  expect(agent.sent.map((m) => m.type)).toContain('auth.prove')
  expect(agent.sent.map((m) => m.type)).not.toContain('auth.resume')
  expect(agent.sent.map((m) => m.type)).not.toContain('auth.pair')
  expect(agent.rawSent.join('\n')).not.toContain('saved-secret-token')
  const saved = await page.evaluate(() => localStorage.getItem('lapclicker.dev-secure.laptops.v1'))
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ laptops: [{ host: '172.20.64.133' }] })
})

test('banners only on calm screens, never on the controls, and not sideways', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [session()], context: context(), seedBrowserPairing: false })
  await agent.install(page)
  await savedLaptop(page, '192.168.1.33')
  await page.goto('/')
  await expect(page.getByRole('status').first()).toContainText('Connected to ')

  for (const name of ['Now Playing', 'Trackpad', 'Keys', 'Launch']) {
    await tab(page, name)
    await expect(page.getByTestId('ad-slot')).toHaveCount(0)
  }
  await tab(page, 'More')
  await expect(page.getByTestId('ad-slot')).toHaveAttribute('data-place', 'more')
  // The strip keeps the page clear of the ad: the More menu still fits without scrolling.
  const overflow = await page.evaluate(() => {
    const s = document.querySelector<HTMLElement>('main > div')
    return s === null ? -1 : s.scrollHeight - s.clientHeight
  })
  expect(overflow).toBeLessThanOrEqual(0)

  await page.getByRole('button', { name: /^Settings/ }).click()
  await expect(page.getByTestId('ad-slot')).toHaveAttribute('data-place', 'settings')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /^Power & display/ }).click()
  await expect(page.getByTestId('ad-slot')).toHaveCount(0)

  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByTestId('ad-slot')).toHaveAttribute('data-place', 'more')
  await page.setViewportSize({ width: 780, height: 360 })
  await expect(page.getByTestId('ad-slot')).toHaveCount(0)

  const places = (await adCalls(page)).filter((c) => c.kind === 'banner').map((c) => c.place)
  expect(new Set(places)).toEqual(new Set(['more', 'settings']))
})

// ---------------------------------------------------------------- Bluetooth mode

const PC = { address: '00:11:22:33:44:55', name: 'SAMS-LAPTOP' }

async function bluetooth(page: Page, fake: { state?: string; hosts?: object[] }) {
  await page.addInitScript((f) => {
    window.__lapclickerBluetooth = { ...f, sent: [] } as unknown as NonNullable<typeof window.__lapclickerBluetooth>
  }, fake)
  await page.goto('/')
  await page.getByRole('button', { name: /^Use Bluetooth/ }).click()
}

function reports(page: Page): Promise<string[]> {
  return page.evaluate(() => (window.__lapclickerBluetooth?.sent ?? []).map((r) => `${String(r.id)}:${r.data}`))
}

test('Bluetooth mode: pair, connect, then trackpad, typing and media keys without the laptop program', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [], context: null, seedBrowserPairing: false })
  await agent.install(page)
  await page.addInitScript(() => {
    sessionStorage.setItem('lapclicker.hintsSeen', '1')
  })
  await bluetooth(page, { hosts: [PC] })

  await expect(page.getByRole('heading', { name: 'Bluetooth mode' })).toBeVisible()
  await page.getByRole('button', { name: 'Make this phone visible' }).click()
  await expect(page.getByText('Visible for 2 minutes')).toBeVisible()
  await expectTapTargets(page)
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await expect(page.getByRole('status').first()).toHaveText('Connected to SAMS-LAPTOP')

  // A tap on the trackpad is a left click: button down, button up.
  const pad = await page.getByTestId('trackpad-surface').boundingBox()
  if (pad === null) throw new Error('no trackpad')
  await page.touchscreen.tap(pad.x + pad.width / 2, pad.y + pad.height / 2)
  await expect.poll(() => reports(page)).toContain('2:01000000000000')
  expect((await reports(page)).filter((r) => r.startsWith('2:')).at(-1)).toBe('2:00000000000000')

  await tab(page, 'Keys')
  await page.getByPlaceholder('Type here - it appears on the laptop').fill('Hi')
  await expect.poll(() => reports(page)).toContain('1:02000b0000000000')
  await expectTapTargets(page)
  await tab(page, 'Media')
  await page.getByRole('button', { name: 'Play / pause' }).click()
  await expect.poll(() => reports(page)).toContain('3:cd00')
  // No ads on the controls, and nothing was sent over Wi-Fi.
  await expect(page.getByTestId('ad-slot')).toHaveCount(0)
  expect(agent.sent).toEqual([])

  // A Mac uses Cmd for copy.
  await tab(page, 'Laptop')
  await page.getByRole('radio', { name: 'Mac' }).click()
  await tab(page, 'Keys')
  await page.getByRole('button', { name: 'Copy' }).click()
  await expect.poll(() => reports(page)).toContain('1:0800060000000000')

  // Remembered for next time, until the person goes back to Wi-Fi.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Bluetooth mode' })).toBeVisible()
  await page.getByRole('button', { name: 'Use Wi-Fi instead' }).click()
  await expect(page.getByRole('heading', { name: 'Choose a laptop' })).toBeVisible()
})

test('switching between Wi-Fi and Bluetooth is one tap at the top of every screen', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [session()], context: context(), seedBrowserPairing: false })
  await agent.install(page)
  await savedLaptop(page, '192.168.1.33')
  await announce(page, [HOME])
  await page.addInitScript((pc) => {
    window.__lapclickerBluetooth = { hosts: [pc], sent: [] }
  }, PC)
  await page.goto('/')
  // A returning user's start-up ad comes first, on the loading screen.
  await expect.poll(async () => (await adCalls(page)).filter((c) => c.kind === 'opening').length).toBe(1)
  await expect(page.getByTestId('opening')).toHaveCount(0)
  const status = page.getByRole('status').first()
  for (const name of ['Now Playing', 'Trackpad', 'Keys', 'Launch', 'More']) {
    await tab(page, name)
    await expect(page.getByRole('radio', { name: 'Bluetooth' })).toBeVisible()
  }
  await expectTapTargets(page)
  await page.getByRole('button', { name: /^Settings/ }).click()
  await expect(page.getByText(/^LapClicker \d+\.\d+\.\d+ for Android$/)).toBeVisible()

  await page.getByRole('radio', { name: 'Bluetooth' }).click()
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await expect(status).toHaveText('Connected to SAMS-LAPTOP')

  // LapClicker is running on the laptop, so going back needs no download.
  await page.getByRole('radio', { name: 'Wi-Fi' }).click()
  const sheet = page.getByRole('dialog', { name: 'Get the full remote with Wi-Fi' })
  await expect(sheet.getByText('is running LapClicker on this Wi-Fi')).toBeVisible()
  const before = agent.urls.length
  await sheet.getByRole('button', { name: 'Switch to Wi-Fi' }).click()
  await expect.poll(() => agent.urls.length).toBeGreaterThan(before)
  await expect(status).toContainText('TEST-LAPTOP')
})

test('Bluetooth mode invites to Wi-Fi: a tip per tab, the download steps, and opening the page on the laptop', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('lapclicker.hintsSeen', '1')
  })
  await bluetooth(page, { hosts: [PC] })
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await expect(page.getByRole('button', { name: "See your laptop's screen here" })).toBeVisible()
  await tab(page, 'Media')
  await page.getByRole('button', { name: "See what's playing" }).click()
  const sheet = page.getByRole('dialog', { name: 'Get the full remote with Wi-Fi' })
  await expect(sheet.getByText('lapclicker.vercel.app')).toBeVisible()
  await page.waitForTimeout(400)
  await expectTapTargets(page)

  // Typed on the laptop by the phone: Win+R, the address, Enter.
  await sheet.getByRole('button', { name: 'Open the page on my laptop' }).click()
  await expect.poll(() => reports(page), { timeout: 5000 }).toContain('1:0000280000000000')
  const keys = (await reports(page)).filter((r) => r.startsWith('1:') && r !== '1:0000000000000000')
  expect(keys.slice(-('https://lapclicker.vercel.app'.length + 2))[0]).toBe('1:0800150000000000')

  // As soon as LapClicker runs on the laptop, the same sheet offers the switch.
  await page.evaluate((home) => {
    window.__lapclickerFakeLaptops = [home]
  }, HOME)
  await expect(sheet.getByRole('button', { name: 'Switch to Wi-Fi' })).toBeVisible()
  await page.keyboard.press('Escape')

  // The tips can be put away; the Laptop tab keeps the offer.
  await page.getByRole('button', { name: 'Hide this tip' }).click()
  await tab(page, 'Keys')
  await expect(page.getByRole('button', { name: 'Open apps with one tap' })).toHaveCount(0)
  await tab(page, 'Laptop')
  await expect(page.getByRole('button', { name: 'Switch to Wi-Fi' })).toBeVisible()
  await expect(page.getByTestId('ad-slot')).toHaveAttribute('data-place', 'laptops')
  // Ads are drawn over the page: the banner steps aside while a sheet is open.
  await page.getByRole('button', { name: 'Switch to Wi-Fi' }).click()
  await expect(page.getByTestId('ad-slot')).toHaveCount(0)
})

test('Bluetooth mode says so when the phone cannot do it', async ({ page }) => {
  await bluetooth(page, { state: 'unsupported' })
  await expect(page.getByRole('heading', { name: "This phone can't be a Bluetooth keyboard" })).toBeVisible()
  await page.getByRole('button', { name: 'Use Wi-Fi instead' }).click()
  await expect(page.getByRole('heading', { name: 'Choose a laptop' })).toBeVisible()
})

test('Bluetooth screens fit small, large and sideways phones', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('lapclicker.hintsSeen', '1')
  })
  await bluetooth(page, { hosts: [PC] })
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await expect(page.getByRole('status').first()).toHaveText('Connected to SAMS-LAPTOP')
  for (const [width, height] of [[360, 600], [412, 839], [780, 360]] as const) {
    await page.setViewportSize({ width, height })
    for (const name of ['Trackpad', 'Keys', 'Media', 'Laptop']) {
      await tab(page, name)
      await page.waitForTimeout(250)
      await page.screenshot({ path: testInfo.outputPath(`bt-${String(width)}x${String(height)}-${name}.png`) })
      const overflow = await page.evaluate(() => {
        const main = document.querySelector('main')
        return main === null ? -1 : main.scrollHeight - main.clientHeight
      })
      expect.soft(overflow, `${name} at ${String(width)}x${String(height)}`).toBe(0)
    }
  }
})

test('Bluetooth mode: every button text and icon sits in the middle', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [], context: null, seedBrowserPairing: false })
  await agent.install(page)
  await page.addInitScript(() => {
    sessionStorage.setItem('lapclicker.hintsSeen', '1')
  })
  const found: string[] = []
  const check = async (screen: string) => {
    await page.waitForTimeout(600)
    for (const o of await offCentre(page)) found.push(`${screen}: "${o.button}" ${String(o.dx)}, ${String(o.dy)}`)
  }
  await page.goto('/')
  await check('choose a laptop')
  await bluetooth(page, { hosts: [PC] })
  await check('bluetooth setup')
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await expect(page.getByRole('status').first()).toHaveText('Connected to SAMS-LAPTOP')
  for (const name of ['Trackpad', 'Keys', 'Media', 'Laptop']) {
    await tab(page, name)
    await check(`bluetooth ${name}`)
  }
  expect(found).toEqual([])
})

// ---------------------------------------------------------------- gamer mode (Premium)

async function premium(page: Page, owned: boolean) {
  await page.addInitScript((has) => {
    sessionStorage.setItem('lapclicker.hintsSeen', '1')
    window.__lapclickerBilling = { premium: has }
  }, owned)
}

/** Drags from the middle of an element by (dx, dy) with one finger (a mouse pointer here). */
async function drag(page: Page, testId: string, dx: number, dy: number) {
  const box = await page.getByTestId(testId).boundingBox()
  if (box === null) throw new Error(`no ${testId}`)
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 4 })
  return async () => {
    await page.mouse.up()
  }
}

test('gamer mode is Premium: the price from Google Play, then one tap to buy', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [], context: null, seedBrowserPairing: false })
  await agent.install(page)
  await premium(page, false)
  await bluetooth(page, { hosts: [PC] })
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await tab(page, 'Games')
  await expect(page.getByText('No limit with Premium')).toBeVisible()
  await expect(page.getByText('AED 5.00', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start gamer mode' })).toHaveCount(0)
  await expectTapTargets(page)
  await page.getByRole('button', { name: 'Get Premium' }).click()
  await expect(page.getByText('Premium is on. Have fun!')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start gamer mode' })).toBeVisible()
})

test('gamer mode over Bluetooth: the stick holds W, shoot holds the button, dragging aims, closing lets go', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [], context: null, seedBrowserPairing: false })
  await agent.install(page)
  await premium(page, true)
  await bluetooth(page, { hosts: [PC] })
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await tab(page, 'Games')
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('button', { name: 'Start gamer mode' }).click()
  await expect(page.getByRole('dialog', { name: 'Gamer mode' })).toBeVisible()
  await expectTapTargets(page)

  const before = (await reports(page)).length
  const letGo = await drag(page, 'gamer-stick', 0, -80)
  await expect.poll(async () => (await reports(page)).slice(before)).toContain('1:00001a0000000000') // W held
  await letGo()
  await expect.poll(async () => (await reports(page)).at(-1)).toBe('1:0000000000000000')

  const shoot = page.getByRole('button', { name: 'Shoot (Left click)' })
  const box = await shoot.boundingBox()
  if (box === null) throw new Error('no shoot button')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await expect(shoot).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(box.x + box.width / 2 - 30, box.y + box.height / 2, { steps: 3 })
  const held = await reports(page)
  expect(held.some((r) => r.startsWith('2:01'))).toBe(true) // left button down
  expect(held.some((r) => /^2:01[0-9a-f]{4}/.test(r) && !r.startsWith('2:010000'))).toBe(true) // moved while held
  await page.mouse.up()
  await expect.poll(async () => (await reports(page)).at(-1)).toBe('2:00000000000000')

  // Closing lets go of whatever another finger still holds (here the stick, with W).
  await drag(page, 'gamer-stick', 0, -80)
  await expect.poll(async () => (await reports(page)).at(-1)).toBe('1:00001a0000000000')
  await page.getByRole('button', { name: 'Close gamer mode' }).evaluate((b: HTMLElement) => {
    b.click()
  })
  await expect(page.getByRole('dialog', { name: 'Gamer mode' })).toHaveCount(0)
  await expect.poll(async () => (await reports(page)).at(-1)).toBe('1:0000000000000000')
  await page.mouse.up()
})

test('gamer mode over Wi-Fi: key.down repeats while held, key.up on letting go', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [], context: null })
  await agent.install(page)
  await premium(page, true)
  await savedLaptop(page, HOME.host)
  await announce(page, [HOME])
  await page.goto('/')
  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 15_000 })
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Gamer mode/ }).click()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('button', { name: 'Start gamer mode' }).click()

  const letGo = await drag(page, 'gamer-stick', 70, -70) // up and right: W and D
  await expect.poll(() => agent.of('key.down').map((m) => (m.payload as { key: string }).key)).toEqual(expect.arrayContaining(['w', 'd']))
  const first = agent.of('key.down').length
  await expect.poll(() => agent.of('key.down').length, { timeout: 3000 }).toBeGreaterThan(first) // "still held"
  await letGo()
  await expect.poll(() => agent.of('key.up').map((m) => (m.payload as { key: string }).key).sort()).toEqual(['d', 'w'])

  await page.getByRole('button', { name: 'Jump (Space)' }).click()
  await expect.poll(() => agent.of('key.up').map((m) => (m.payload as { key: string }).key)).toContain('space')
})

test('gamer mode buttons: choose how many extras and what each presses, kept on the phone', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [], context: null, seedBrowserPairing: false })
  await agent.install(page)
  await premium(page, true)
  await bluetooth(page, { hosts: [PC] })
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await tab(page, 'Games')
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('button', { name: 'Start gamer mode' }).click()
  await page.getByLabel('Game', { exact: true }).selectOption('fast')
  await expect(page.getByRole('button', { name: 'Crouch (Shift)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Melee (Q)' })).toBeVisible()

  await page.getByRole('button', { name: 'Buttons', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Fast shooter buttons' })
  await sheet.getByRole('button', { name: 'One more button' }).click()
  await sheet.getByLabel('Name').last().fill('Spray')
  await sheet.getByLabel('Presses').last().selectOption('key:t')
  await page.getByRole('button', { name: 'Close', exact: true }).click({ position: { x: 12, y: 12 } }) // a tap beside the sheet
  await expect(page.getByRole('button', { name: 'Spray (T)' })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await tab(page, 'Games')
  await page.getByRole('button', { name: 'Start gamer mode' }).click()
  await expect(page.getByRole('button', { name: 'Spray (T)' })).toBeVisible()
})

test('gamer mode scope: one tap stays scoped while shooting, the next lets go, and Hold is a choice', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [], context: null, seedBrowserPairing: false })
  await agent.install(page)
  await premium(page, true)
  await bluetooth(page, { hosts: [PC] })
  await page.getByRole('button', { name: /SAMS-LAPTOP/ }).click()
  await tab(page, 'Games')
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('button', { name: 'Start gamer mode' }).click()
  const scope = page.getByRole('button', { name: 'Scope (Right click)' })
  const last = async () => (await reports(page)).at(-1)

  await scope.click()
  await expect(scope).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(last).toBe('2:02000000000000') // right button stays down
  await page.getByRole('button', { name: 'Shoot (Left click)' }).click()
  await expect.poll(() => reports(page)).toContain('2:03000000000000') // shooting while scoped
  await expect.poll(last).toBe('2:02000000000000')
  await scope.click()
  await expect(scope).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(last).toBe('2:00000000000000')

  // Losing the app's focus while scoped lets go on the laptop and on the button.
  await scope.click()
  await expect.poll(last).toBe('2:02000000000000')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(scope).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(last).toBe('2:00000000000000')

  await page.getByRole('button', { name: 'Buttons', exact: true }).click()
  await page.getByRole('radio', { name: 'Hold' }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click({ position: { x: 12, y: 12 } })
  await scope.click()
  await expect(scope).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(last).toBe('2:00000000000000')

  // With all eight extras, nothing overlaps or leaves the screen, on small phones too.
  for (const [width, height] of [[568, 320], [640, 320], [740, 360], [844, 390], [930, 430]] as const) {
    await page.setViewportSize({ width, height })
    const clashes = await page.getByRole('dialog', { name: 'Gamer mode' }).evaluate((dialog) => {
      const parts = [...dialog.querySelectorAll<HTMLElement>('button, select, [data-testid="gamer-stick"]')].map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent, r: el.getBoundingClientRect() }))
      const out: string[] = []
      parts.forEach((a, i) => {
        if (a.r.left < 0 || a.r.top < 0 || a.r.right > innerWidth || a.r.bottom > innerHeight) out.push(`${a.name} leaves the screen`)
        for (const b of parts.slice(i + 1)) {
          if (a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`${a.name} overlaps ${b.name}`)
        }
      })
      return out
    })
    expect(clashes, `${String(width)}x${String(height)}`).toEqual([])
    await page.screenshot({ path: test.info().outputPath(`gamer-${String(width)}.png`) })
  }
})

/** A real finger, not a mouse: the tabs change on touch swipes only. */
async function fingerSwipe(page: Page, from: { x: number; y: number }, dx: number) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (dx * i) / 6, y: from.y }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

test('gamer mode: swiping to look around never changes the app tab underneath', async ({ page }) => {
  const agent = new FakeAgent({ sessions: [], context: null })
  await agent.install(page)
  await premium(page, true)
  await savedLaptop(page, HOME.host)
  await announce(page, [HOME])
  await page.goto('/')
  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 15_000 })
  await tab(page, 'More')
  await page.getByRole('button', { name: /^Gamer mode/ }).click()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('button', { name: 'Start gamer mode' }).click()
  const box = await page.getByTestId('gamer-look').boundingBox()
  if (box === null) throw new Error('no look pad')
  const start = { x: box.x + 60, y: box.y + 60 }
  for (const dx of [220, 220, 160]) {
    await fingerSwipe(page, start, dx)
    await fingerSwipe(page, { x: start.x + dx, y: start.y }, -dx)
  }
  await expect(page.getByRole('dialog', { name: 'Gamer mode' })).toBeVisible()
  await expect.poll(() => agent.of('input.move').length).toBeGreaterThan(10)
  await page.getByRole('button', { name: 'Close gamer mode' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'More' })).toHaveAttribute('aria-current', 'page')
})

async function wifiRemote(page: Page, owned: boolean, ctx: object | null = null) {
  const agent = new FakeAgent({ sessions: [], context: ctx })
  await agent.install(page)
  await premium(page, owned)
  await savedLaptop(page, HOME.host)
  await announce(page, [HOME])
  await page.goto('/')
  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 15_000 })
  return agent
}
const KRUNKER = context({ app: 'Brave', processName: 'brave.exe', windowTitle: 'Krunker - Brave', site: null })
const VALORANT = context({ app: 'VALORANT', processName: 'VALORANT-Win64-Shipping.exe', windowTitle: 'VALORANT', category: 'other', site: null })

test('a game open on the laptop offers gamer mode, with its buttons ready', async ({ page }) => {
  await wifiRemote(page, true, KRUNKER)
  await expect(page.getByText('Play Krunker?')).toBeVisible()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Gamer mode' })
  await expect(dialog.getByRole('button', { name: 'Melee (Q)' })).toBeVisible()
  // Full screen and sideways while playing, back to normal after.
  await page.getByRole('button', { name: 'Close gamer mode' }).click()
  await expect(dialog).toHaveCount(0)
  expect((await page.evaluate(() => window.__lapclickerGameScreen ?? [])).at(0)).toBe(true)
  expect((await page.evaluate(() => window.__lapclickerGameScreen ?? [])).at(-1)).toBe(false)
  // Dismissed, it stays away.
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await expect(page.getByText('Play Krunker?')).toHaveCount(0)
})

test('Valorant, or no Premium yet, opens the gamer mode page instead', async ({ page }) => {
  await wifiRemote(page, true, VALORANT)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('radio', { name: 'Games' })).toBeChecked()
  await expect(page.getByText(/For games with anti-cheat, use Bluetooth mode/)).toBeVisible()
  await expect(page.getByText('Play Valorant?')).toHaveCount(0) // already there
})

test('watch an ad, play 30 minutes: only a watched ad counts, and time running out lets go of the keys', async ({ page }) => {
  const agent = await wifiRemote(page, false)
  await tab(page, 'Trackpad')
  await page.getByRole('radio', { name: 'Games' }).click()
  const watch = page.getByRole('button', { name: 'Watch an ad, play 30 minutes' })
  const start = page.getByRole('button', { name: 'Start gamer mode' })
  for (const [result, says] of [['none', "There's no ad to show right now"], ['skipped', 'The ad was closed early']] as const) {
    await page.evaluate((r) => (window.__lapclickerReward = r), result)
    await watch.click()
    await expect(page.getByRole('alert')).toContainText(says)
    await expect(start).toHaveCount(0)
  }
  await page.evaluate(() => (window.__lapclickerReward = 'earned'))
  await watch.click()
  await expect(page.getByText('30 min left. The clock only runs while you play.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Watch an ad for 30 more minutes' })).toBeVisible()
  await page.waitForTimeout(600)
  expect(await offCentre(page)).toEqual([])
  await page.screenshot({ path: test.info().outputPath('ad-time-left.png') })

  // Kept after a restart. With 4 seconds left, the stick is held as the time runs out.
  await page.evaluate(() => {
    localStorage.setItem('lapclicker.playTime', '4000')
  })
  await page.reload()
  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 15_000 })
  await tab(page, 'Trackpad')
  await page.getByRole('radio', { name: 'Games' }).click()
  await start.click()
  const dialog = page.getByRole('dialog', { name: 'Gamer mode' })
  // Upright, nobody can play yet: the clock waits.
  await page.waitForTimeout(2500)
  await expect(dialog.getByText('4 s left')).toBeVisible()
  await page.setViewportSize({ width: 844, height: 390 })
  const letGo = await drag(page, 'gamer-stick', 0, -80)
  await expect.poll(() => agent.of('key.down').length).toBeGreaterThan(0)
  await expect(dialog.getByRole('heading', { name: 'Your time is up' })).toBeVisible({ timeout: 8000 })
  await expect.poll(() => agent.of('key.up').length).toBeGreaterThan(0)
  await letGo()
  await expect(page.getByTestId('gamer-stick')).toHaveCount(0)
  for (const [width, height, name] of [[844, 390, 'sideways'], [640, 320, 'small'], [390, 780, 'upright']] as const) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(400)
    expect(await offCentre(page), name).toEqual([])
    await expectTapTargets(page)
    await expect(dialog.getByRole('button', { name: 'See Premium' })).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: test.info().outputPath(`time-up-${name}.png`) })
  }
  await page.setViewportSize({ width: 844, height: 390 })
  await dialog.getByRole('button', { name: 'Watch an ad for 30 more minutes' }).click()
  await expect(page.getByTestId('gamer-stick')).toBeVisible()
  await expect(dialog.getByText('30 min left')).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('playing.png') })

  // The bar has room for the layout's name and the time left, upright on a small phone too.
  for (const [width, height] of [[320, 640], [360, 740], [568, 320], [640, 320]] as const) {
    await page.setViewportSize({ width, height })
    const outside = await dialog.locator('header').evaluate((bar) => [...bar.children].filter((el) => !el.classList.contains('sr-only') && (el.getBoundingClientRect().right > innerWidth || el.scrollWidth > el.clientWidth + 1)).map((el) => el.textContent))
    expect.soft(outside, `${String(width)}x${String(height)}`).toEqual([])
    await page.screenshot({ path: test.info().outputPath(`bar-${String(width)}.png`) })
  }
})

test('gamer mode is in sight: Games on the Trackpad tab, and first in More', async ({ page }) => {
  await wifiRemote(page, false)
  for (const [width, height, name] of [[390, 780, 'upright'], [360, 600, 'small'], [640, 320, 'sideways']] as const) {
    await page.setViewportSize({ width, height })
    await tab(page, 'Trackpad')
    await page.getByRole('radio', { name: 'Games' }).click()
    await expect(page.getByRole('button', { name: 'Get Premium' })).toBeVisible()
    await page.waitForTimeout(600)
    expect(await offCentre(page), `${name} games`).toEqual([])
    await expectTapTargets(page)
    await page.screenshot({ path: test.info().outputPath(`games-${name}.png`) })
    await tab(page, 'More')
    await expect(page.getByRole('list').locator('main button, button').first()).toBeVisible()
    await page.waitForTimeout(600)
    expect(await offCentre(page), `${name} more`).toEqual([])
    await page.screenshot({ path: test.info().outputPath(`more-${name}.png`) })
  }
})

test('gamer mode is introduced once, from the second start on', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('lapclicker.starts') === null) localStorage.setItem('lapclicker.starts', '1')
  })
  await wifiRemote(page, false)
  const intro = page.getByRole('dialog', { name: 'New: gamer mode' })
  await expect(intro).toBeVisible({ timeout: 8000 })
  await page.waitForTimeout(600)
  await page.screenshot({ path: test.info().outputPath('intro.png') })
  await intro.getByRole('button', { name: 'Show me' }).click()
  await expect(page.getByRole('radio', { name: 'Games' })).toBeChecked()
  await page.reload()
  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 15_000 })
  await page.waitForTimeout(3500)
  await expect(intro).toHaveCount(0)
})
