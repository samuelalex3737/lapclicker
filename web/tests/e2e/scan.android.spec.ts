/**
 * Scanning the laptop's QR code in the Android app. The camera is stood in for by a drawing of a
 * laptop screen; the QR codes on it are the ones the laptop program itself draws.
 */
import { execFileSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { offCentre } from './centering.ts'
import { FakeAgent } from './fakeAgent.ts'
import { expectTapTargets } from './helpers.ts'

const PAIR = 'http://192.168.1.33:7777/?pair=123456'
const OTHER = 'https://example.com/menu'
const HOME = { agentId: 'a1b2c3d4e5f60718', name: 'TEST-LAPTOP', host: '192.168.1.33', port: 7777, https: false }

let codes: Record<string, string> = {}
test.beforeAll(() => {
  const script = 'import json,sys; from lapclicker.desktop import qr_svg; print(json.dumps({u: qr_svg(u) for u in sys.argv[1:]}))'
  codes = JSON.parse(execFileSync('uv', ['run', '--project', '../agent', 'python', '-c', script, PAIR, OTHER], { encoding: 'utf8' })) as Record<string, string>
})

declare global {
  interface Window {
    /** What the stand-in camera sees (an SVG), or how it fails. */
    __camera: { svg?: string | undefined; fail?: string | undefined; streams: MediaStream[] }
  }
}

async function camera(page: Page, start: { svg?: string | undefined; fail?: string | undefined }) {
  await page.addInitScript((given) => {
    window.__camera = { ...given, streams: [] }
    const open = async () => {
      if (window.__camera.fail !== undefined) throw new DOMException('no', window.__camera.fail)
      const canvas = document.createElement('canvas')
      canvas.width = 720
      canvas.height = 1280 // a phone held upright
      const c = canvas.getContext('2d')
      if (c === null) throw new Error('no canvas')
      let shown: string | undefined
      let image: HTMLImageElement | null = null
      setInterval(() => {
        const { svg } = window.__camera
        if (svg !== shown) {
          shown = svg
          image = null
          if (svg !== undefined) {
            const next = new Image()
            next.onload = () => (image = next)
            next.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
          }
        }
        c.fillStyle = '#39404d'
        c.fillRect(0, 0, 720, 1280)
        if (image === null) return
        // Held a little crooked, the code a third of the picture's width.
        c.save()
        c.translate(380, 620)
        c.rotate(0.12)
        c.fillStyle = '#fff'
        c.fillRect(-140, -140, 280, 280)
        c.drawImage(image, -125, -125, 250, 250)
        c.restore()
      }, 50)
      const stream = canvas.captureStream(20)
      window.__camera.streams.push(stream)
      return Promise.resolve(stream)
    }
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: open }, configurable: true })
  }, start)
}

const camerasOn = (page: Page) => page.evaluate(() => window.__camera.streams.filter((s) => s.active).length)

async function app(page: Page, options: Partial<ConstructorParameters<typeof FakeAgent>[0]> = {}) {
  const agent = new FakeAgent({ sessions: [], context: null, seedBrowserPairing: false, ...options })
  await agent.install(page)
  await page.goto('/')
  return agent
}

test("scan the laptop's QR code: paired without typing, and the camera goes off", async ({ page }) => {
  await camera(page, { svg: codes[PAIR] })
  const agent = await app(page)
  await page.getByRole('button', { name: 'Scan QR code' }).click()
  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 15_000 })
  expect(agent.urls).toEqual(['ws://192.168.1.33:7777/ws'])
  expect(agent.sent.filter((m) => m.type === 'auth.pair').map((m) => m.payload)).toEqual([expect.objectContaining({ code: '123456' })])
  expect(await camerasOn(page)).toBe(0)
  // Saved for next time.
  const saved = await page.evaluate(() => localStorage.getItem('lapclicker.dev-secure.laptops.v1'))
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ current: HOME.agentId, laptops: [{ host: '192.168.1.33', port: 7777 }] })
})

test('another QR code is refused, and scanning goes on until the right one', async ({ page }) => {
  await camera(page, { svg: codes[OTHER] })
  const agent = await app(page)
  await page.getByRole('button', { name: 'Scan QR code' }).click()
  await expect(page.getByText("That's another QR code.")).toBeVisible()
  expect(agent.urls).toEqual([])
  await page.evaluate((svg) => (window.__camera.svg = svg), codes[PAIR])
  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 15_000 })
})

test('no camera permission: says how to allow it, and the 6-digit code still works', async ({ page }) => {
  await camera(page, { fail: 'NotAllowedError' })
  await page.addInitScript((l) => (window.__lapclickerFakeLaptops = [l]), HOME)
  await app(page)
  await page.getByRole('button', { name: /TEST-LAPTOP.*Tap to pair/ }).click()
  await page.getByRole('button', { name: 'Scan QR code instead' }).click()
  const dialog = page.getByRole('dialog', { name: 'Scan QR code' })
  await expect(dialog.getByRole('alert')).toContainText('LapClicker needs the camera to scan')
  // Allowed now: Try again opens the camera.
  await page.evaluate(() => (window.__camera.fail = undefined))
  await dialog.getByRole('button', { name: 'Try again' }).click()
  await expect(dialog.getByText('Point your phone at the QR code')).toBeVisible()
  await expect.poll(() => camerasOn(page)).toBe(1)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect.poll(() => camerasOn(page)).toBe(0)
  await page.getByPlaceholder('000000').fill('123456')
  await page.getByRole('button', { name: 'Pair', exact: true }).click()
  await expect(page.getByRole('status').first()).toContainText('Connected to ', { timeout: 15_000 })
})

test("a laptop that can't be reached: says so, whether it refuses or never answers", async ({ page }) => {
  await camera(page, { svg: codes[PAIR] })
  await app(page, { unreachable: () => true })
  await page.getByRole('button', { name: 'Scan QR code' }).click()
  await expect(page.getByRole('alert')).toContainText("The laptop didn't answer.")
  await expect(page.getByPlaceholder('000000')).toBeVisible()

  await page.routeWebSocket('**/ws', () => undefined) // opens, then silence
  await page.getByRole('button', { name: 'Scan QR code instead' }).click()
  await expect(page.getByRole('button', { name: 'Pairing...' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('alert')).toContainText("The laptop didn't answer.", { timeout: 13_000 })
  // Back to the list: nothing half-paired is left behind.
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { name: 'Choose a laptop' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('lapclicker.dev-secure.laptops.v1'))).toBeNull()
})

test('the scanner fits every phone, and the camera is off in the background', async ({ page }) => {
  await camera(page, { svg: codes[OTHER] })
  await app(page)
  for (const [width, height] of [[390, 780], [320, 568], [844, 390], [568, 320]] as const) {
    await page.setViewportSize({ width, height })
    const size = `${String(width)}x${String(height)}`
    await expect(page.getByRole('button', { name: 'Scan QR code' })).toBeVisible()
    expect(await offCentre(page), size).toEqual([])
    // Nothing is cut off at the top, where scrolling couldn't reach it.
    const top = await page.getByRole('main').evaluate((main) => {
      main.scrollTop = 0
      return main.querySelector('svg, img')?.getBoundingClientRect().top ?? -1
    })
    expect(top, size).toBeGreaterThanOrEqual(0)
    await page.screenshot({ path: test.info().outputPath(`list-${size}.png`) })
    await page.getByRole('button', { name: 'Scan QR code' }).click()
    const dialog = page.getByRole('dialog', { name: 'Scan QR code' })
    await expect(dialog.getByText("That's another QR code.")).toBeInViewport({ ratio: 1 })
    await expectTapTargets(page)
    await page.screenshot({ path: test.info().outputPath(`scan-${size}.png`) })
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Scan QR code' }).click()
  await expect.poll(() => camerasOn(page)).toBe(1)
  const setHidden = (hidden: boolean) =>
    page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { value: h, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await setHidden(true)
  await expect.poll(() => camerasOn(page)).toBe(0)
  await setHidden(false)
  await expect.poll(() => camerasOn(page)).toBe(1)
})
