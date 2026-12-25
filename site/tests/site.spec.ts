import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  [320, 568], [360, 640], [393, 852], [600, 960], [768, 1024], [1024, 768], [1280, 800], [1920, 1080], [844, 390],
] as const

async function pointer(page: Page) {
  const at = await page.getByTestId('pointer').evaluate((el) => ({ x: parseFloat(el.style.left), y: parseFloat(el.style.top) }))
  return at
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('fits every screen without sideways scrolling, with nothing cut off', async ({ page }) => {
  for (const path of ['/', '/privacy/']) {
    await page.goto(path)
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      const wide = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth
        return [...document.querySelectorAll<HTMLElement>('main *, header *, footer *')]
          .filter((el) => el.closest('[data-testid="laptop-screen"]') === null && el.getBoundingClientRect().right > limit + 1)
          .map((el) => `${el.tagName} ${el.textContent.slice(0, 30)}`)
      })
      expect(wide, `${path} at ${String(width)}x${String(height)}`).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    }
  }
})

test('the demo works like the app: drag moves the pointer, a tap clicks, the buttons control the film', async ({ page }) => {
  await page.goto('/')
  const pad = page.getByTestId('trackpad')
  await pad.scrollIntoViewIfNeeded()
  const box = await pad.boundingBox()
  if (box === null) throw new Error('no trackpad')
  const before = await pointer(page)
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.55, { steps: 8 })
  await page.mouse.up()
  const after = await pointer(page)
  expect(after.x).toBeGreaterThan(before.x + 15)
  expect(after.y).toBeGreaterThan(before.y + 10)

  // The keyboard does the same: onto the film's button, then Enter plays it.
  const film = page.locator('.film').first()
  await expect(film).toHaveAttribute('data-playing', 'false')
  await pad.focus()
  for (let i = 0; i < 30 && Math.abs((await pointer(page)).x - 50) > 3; i += 1) await page.keyboard.press((await pointer(page)).x > 50 ? 'ArrowLeft' : 'ArrowRight')
  for (let i = 0; i < 30 && Math.abs((await pointer(page)).y - 50) > 4; i += 1) await page.keyboard.press((await pointer(page)).y > 50 ? 'ArrowUp' : 'ArrowDown')
  await page.keyboard.press('Enter')
  await expect(film).toHaveAttribute('data-playing', 'true')

  await page.getByRole('button', { name: 'Pause the film' }).click()
  await expect(film).toHaveAttribute('data-playing', 'false')
  await page.getByRole('button', { name: 'Next film' }).click()
  await expect(page.getByText('First light')).toBeVisible()
  await page.getByRole('slider', { name: 'Laptop volume' }).fill('0')
  await expect(page.getByRole('slider', { name: 'Laptop volume' })).toHaveValue('0')
})

test('a finger shows the pointer, the tap and the volume, once the demo is in view', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const volume = page.getByRole('slider', { name: 'Laptop volume' })
  await volume.scrollIntoViewIfNeeded()
  await expect(page.locator('.film').first()).toHaveAttribute('data-playing', 'true', { timeout: 8000 })
  await expect(page.getByTestId('volume-finger')).toBeVisible()
  await expect.poll(async () => Number(await volume.inputValue()), { intervals: [50] }).toBeGreaterThan(75)
  await expect(volume).toHaveValue('60')
  await expect(page.getByTestId('volume-finger')).toHaveCount(0)
})

test('the show stops as soon as someone takes over', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const volume = page.getByRole('slider', { name: 'Laptop volume' })
  await volume.scrollIntoViewIfNeeded()
  await expect(page.getByTestId('volume-finger')).toBeVisible({ timeout: 8000 })
  await page.getByRole('button', { name: 'Next film' }).click()
  await expect(page.getByTestId('volume-finger')).toHaveCount(0)
  const left = await volume.inputValue()
  await page.waitForTimeout(700)
  await expect(volume).toHaveValue(left)
})

test('light and dark: follows the device, switches with the sun and moon, and remembers', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Use light mode' }).click()
  await expect(html).toHaveAttribute('data-theme', 'light')
  await page.goto('/privacy/')
  await expect(html).toHaveAttribute('data-theme', 'light')
})

test('what to install: each choice opens its own steps', async ({ page }) => {
  await page.goto('/')
  const choices = page.locator('#choose')
  await expect(choices.getByRole('heading', { level: 3 })).toHaveText(['Only the Android app', 'The Android app and the laptop program', 'Only the laptop program'])
  await expect(choices.getByText("See your laptop's screen")).toBeVisible()
  for (const [title, way, step] of [
    ['Only the laptop program', 'Browser', 'Install it on the laptop'],
    ['The Android app and the laptop program', 'Wi-Fi', 'Install both'],
    ['Only the Android app', 'Bluetooth', 'Open the app'],
  ] as const) {
    await choices.getByRole('link', { name: `Show the steps: ${title}` }).click()
    await expect(page.getByRole('radio', { name: way })).toBeChecked()
    await expect(page.getByRole('radio', { name: way })).toBeInViewport()
    await expect(page.getByRole('heading', { name: step })).toBeInViewport()
  }
})

test('the steps change with Bluetooth and Wi-Fi', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Make your phone visible' })).toBeVisible()
  await page.getByRole('radio', { name: 'Wi-Fi' }).click()
  await expect(page.getByRole('heading', { name: 'Type the code' })).toBeVisible()
})

test('links go where they say, and unfinished stores are not links', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Created by Samuel Alex')).toBeVisible()
  await expect(page.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://linkedin.com/in/samuel-alex-47496a289')
  await expect(page.getByRole('link', { name: 'Portfolio' })).toHaveAttribute('href', 'https://samuel-alex.vercel.app')
  await expect(page.getByText(/Coming soon/)).toHaveCount(1)
  await expect(page.getByText(/source code/i)).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Google Play/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Microsoft Store/ })).toHaveAttribute('href', 'https://apps.microsoft.com/detail/9N8JXTJ3N3G7')
  await page.getByRole('link', { name: 'Privacy policy' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('LapClicker privacy policy')
  await expect(page.getByText('**')).toHaveCount(0)
  await expect(page.getByText(/draft/i)).toHaveCount(0)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`accessible in ${scheme} mode, with buttons big enough to tap`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    for (const path of ['/', '/privacy/']) {
      await page.goto(path)
      const results = await new AxeBuilder({ page }).analyze()
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, a, summary, input')]
          .filter((el) => el.closest('.prose') === null && el.getBoundingClientRect().height < 43.5)
          .map((el) => el.textContent),
      )
      expect(small).toEqual([])
    }
  })
}
