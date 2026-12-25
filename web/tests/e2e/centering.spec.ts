/**
 * Every button's text and icon sit in the middle of the button, on every main screen, upright and
 * sideways, in the browser page and in the Android app's Bluetooth mode.
 */
import { expect, test, type Page } from '@playwright/test'
import { offCentre } from './centering.ts'
import { FakeAgent, context, session } from './fakeAgent.ts'

async function tab(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name }).click()
}

async function more(page: Page, item: RegExp) {
  await tab(page, 'More')
  const back = page.getByRole('button', { name: 'Back', exact: true })
  if (await back.isVisible()) await back.click()
  await page.getByRole('button', { name: item }).click()
}

const found: string[] = []

async function check(page: Page, screen: string) {
  // Measured once the screen has settled: springs and fades end within half a second.
  await page.waitForTimeout(600)
  for (const o of await offCentre(page)) found.push(`${screen}: "${o.button}" is off by ${String(o.dx)}, ${String(o.dy)} px`)
}

for (const size of [
  { name: 'upright', width: 390, height: 780 },
  { name: 'sideways', width: 800, height: 380 },
]) {
  test(`buttons are centred on every screen: ${size.name}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'android-app')
    test.setTimeout(180_000)
    found.length = 0
    await page.setViewportSize({ width: size.width, height: size.height })
    const agent = new FakeAgent({ sessions: [session(), session({ id: 'w2', appName: 'Brave', title: 'Second player' })], context: context(), ai: true })
    await agent.install(page)
    await page.goto('/')
    await expect(page.getByRole('status').first()).toContainText('Connected to ')
    await check(page, 'now playing')
    await page.getByRole('radio', { name: 'Movie' }).click()
    await check(page, 'movie')
    await page.getByRole('radio', { name: 'Slides' }).click()
    await check(page, 'slides')
    await tab(page, 'Trackpad')
    await check(page, 'trackpad')
    await page.getByRole('radio', { name: 'Screen' }).click()
    await check(page, 'screen')
    await tab(page, 'Keys')
    await check(page, 'keys')
    await page.getByRole('radio', { name: 'Buttons' }).click()
    await check(page, 'keys buttons')
    await tab(page, 'Launch')
    await check(page, 'launch')
    await tab(page, 'More')
    await check(page, 'more')
    for (const item of [/^Power & display/, /^Sleep timer/, /^Scenes/, /^Ask LapClicker/, /^Send to laptop/, /^Layouts/, /^Laptops/, /^Settings/]) {
      await more(page, item)
      await check(page, item.source.slice(1))
    }
    expect(found).toEqual([])
  })
}

for (const width of [320, 360, 390, 430]) {
  test(`Launch: each button's icon stays beside its words at ${String(width)}px`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'android-app')
    await page.setViewportSize({ width, height: 780 })
    const agent = new FakeAgent({ sessions: [], context: null })
    await agent.install(page)
    await page.goto('/')
    await tab(page, 'Launch')
    for (const name of ['Open a website', 'Add shortcut']) {
      const button = page.getByRole('button', { name })
      const icon = await button.locator('svg').boundingBox()
      const words = await button.locator('span').boundingBox()
      if (icon === null || words === null) throw new Error(`no ${name}`)
      expect(icon.x + icon.width, name).toBeLessThanOrEqual(words.x)
      if (width >= 360) expect(words.height, `${name} is on one line`).toBeLessThan(24)
    }
  })
}
