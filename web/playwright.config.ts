import { defineConfig, devices } from '@playwright/test'
import { e2eHome, seedHome } from './tests/e2e/seed.ts'

// Ports used only by the e2e run, so a real agent on 7777 is never touched.
const AGENT_PORT = 7787
const WEB_PORT = 5183
// The Android app's build (vite --mode android), run in Chromium with stand-ins for its native
// parts (discovery, secure storage) and for AdMob.
const ANDROID_WEB_PORT = 5184

const home = e2eHome()
seedHome(home)

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${String(WEB_PORT)}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'iphone-15', use: { ...devices['iPhone 15'] }, testIgnore: /android\.spec\.ts/ },
    { name: 'pixel-8', use: { ...devices['Pixel 8'] }, testIgnore: /android\.spec\.ts/ },
    {
      name: 'android-app',
      use: { ...devices['Pixel 8'], baseURL: `http://127.0.0.1:${String(ANDROID_WEB_PORT)}` },
      testMatch: /android\.spec\.ts/,
    },
  ],
  webServer: [
    {
      // --input-dry-run: the tests never move the real mouse; actions are logged instead.
      command: `uv run --project ../agent python -m lapclicker --port ${String(AGENT_PORT)} --input-dry-run`,
      url: `http://127.0.0.1:${String(AGENT_PORT)}/api/health`,
      env: { LAPCLICKER_HOME: home },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npm run dev -- --port ${String(WEB_PORT)} --strictPort`,
      url: `http://127.0.0.1:${String(WEB_PORT)}`,
      env: { LAPCLICKER_AGENT_PORT: String(AGENT_PORT) },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npm run dev -- --mode android --port ${String(ANDROID_WEB_PORT)} --strictPort`,
      url: `http://127.0.0.1:${String(ANDROID_WEB_PORT)}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
