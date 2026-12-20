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
