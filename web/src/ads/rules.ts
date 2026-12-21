/**
 * Where ads may appear, and how often. Pure rules, unit-tested (tests/unit/android.test.ts).
 *
 * Google forbids ads placed where people tap by accident, so ads stay off every screen used
 * to control the laptop. Banners go only on calm screens; full-screen ads only at natural
 * breaks, with a cap. A video ad that gives play time shows only when someone asks for it.
 */
import type { MoreScreen, TabId } from '../store/ui.ts'

/** Calm screens that may carry a banner. */
export type BannerPlace = 'picker' | 'more' | 'settings' | 'laptops'

/** The banner place for the screen showing in the remote, or null for no banner. */
export function bannerPlaceFor(tab: TabId, more: MoreScreen): BannerPlace | null {
  if (tab !== 'more') return null // Now Playing, Trackpad, Keys, Launch: never
  if (more === 'menu') return 'more'
  if (more === 'settings') return 'settings'
  if (more === 'laptops') return 'laptops'
  return null // power, scenes, timer, AI, send, layouts, devices: in use, no banner
}

/** Banners only when the phone is upright: sideways, a full-width banner would cover the tab rail. */
export function bannersAllowed(viewport: { width: number; height: number }): boolean {
  return viewport.height > viewport.width
}

/**
 * Full-screen ads, at two natural breaks only:
 * - `opening`: Google's app open format, on the loading screen when the app starts. An ordinary
 *   full-screen ad is not allowed there, and neither is one that arrives after the controls.
 * - `paired`: an ordinary one, right after a laptop is paired.
 */
export type FullScreenReason = 'opening' | 'paired'

export const OPENING_GAP_MS = 4 * 60 * 60 * 1000
/** After pairing, one ad - but never two in a row if someone pairs twice quickly. */
export const AFTER_PAIRING_GAP_MS = 60 * 1000
/** How long someone who asked for a video ad waits for it to load. */
export const REWARD_WAIT_MS = 20_000
/** How long the loading screen may wait for its ad. Later than this, the start goes without one. */
export const OPENING_WAIT_MS = 3000

export function mayShowFullScreen(reason: FullScreenReason, lastShownAt: number | null, now: number): boolean {
  if (lastShownAt === null) return true
  const since = now - lastShownAt
  if (since < 0) return true // the clock went back: don't punish, don't block forever
  return since >= (reason === 'paired' ? AFTER_PAIRING_GAP_MS : OPENING_GAP_MS)
}

export interface AdUnits {
  banner: string
  interstitial: string
  appOpen: string
  rewarded: string
}

/** Google's published test ad units: used whenever no real ids were given to the build. */
export const TEST_AD_UNITS: AdUnits = {
  banner: 'ca-app-pub-3940256099942544/9214589741',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  appOpen: 'ca-app-pub-3940256099942544/9257395921',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
}

/** The real units when all four were given, else Google's test ones: never a mix. */
export function adUnits(env: { [K in keyof AdUnits]?: string | undefined }): AdUnits & { testing: boolean } {
  const { banner = '', interstitial = '', appOpen = '', rewarded = '' } = env
  return banner !== '' && interstitial !== '' && appOpen !== '' && rewarded !== ''
    ? { banner, interstitial, appOpen, rewarded, testing: false }
    : { ...TEST_AD_UNITS, testing: true }
}
