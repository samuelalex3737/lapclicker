import { defineConfig } from '@playwright/test'
import base from './playwright.config.ts'

/** Draws the Microsoft Store pictures (store/), with the same throwaway laptop program the tests use. */
export default defineConfig({
  ...base,
  testDir: 'store',
  workers: 3,
  timeout: 120_000,
  reporter: 'list',
  // The pictures are made from the screens, so those come first.
  projects: [
    { name: 'screens', testMatch: 'screens.spec.ts' },
    { name: 'pictures', testMatch: 'pictures.spec.ts', dependencies: ['screens'] },
  ],
})
