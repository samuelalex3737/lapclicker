/**
 * Ads in the Android app (AdMob). The page the laptop serves has none: everything here is
 * dropped from that build (__ANDROID__ is false there).
 *
 * - Consent first: Google's consent form (UMP) for people who need it (EEA, UK); no ad is
 *   requested until Google says ads may be requested.
 * - Test ads unless real ad unit ids were given to the build.
 * - In a plain browser (development, Playwright) a recorder stands in for AdMob, so tests
 *   can check where ads would appear.
 */
import { Capacitor } from '@capacitor/core'
import { create } from 'zustand'
import { adUnits, mayShowFullScreen, OPENING_WAIT_MS, REWARD_WAIT_MS, type BannerPlace, type FullScreenReason } from './rules.ts'

export interface AdsBackend {
  /** Ask for consent where needed; resolves true when ads may be requested. */
  start(): Promise<boolean>
  showBanner(marginDp: number): Promise<void>
  hideBanner(): Promise<void>
  showInterstitial(): Promise<void>
  /** The start-up ad (Google's app open format): loaded first, so it only shows if it's in time. */
  loadOpening(): Promise<void>
  showOpening(): Promise<void>
  /** The video ad someone asks for. True once it's closed after being watched, false if closed early. */
  loadReward(): Promise<void>
  showReward(): Promise<boolean>
  /** Called with the banner's height in dp whenever it changes. */
  onBannerHeight(listener: (height: number) => void): void
  /** Whether Settings must offer "Ad privacy choices" (Google requires it where consent applies). */
  privacyOptionsRequired(): boolean
  showPrivacyOptions(): Promise<void>
}

const units = /* @__PURE__ */ adUnits({
  banner: import.meta.env.VITE_ADMOB_BANNER_ID,
  interstitial: import.meta.env.VITE_ADMOB_INTERSTITIAL_ID,
  appOpen: import.meta.env.VITE_ADMOB_APP_OPEN_ID,
  rewarded: import.meta.env.VITE_ADMOB_REWARDED_ID,
})

function admobBackend(): AdsBackend {
  let privacyRequired = false
  const heightListeners: ((height: number) => void)[] = []
  const load = () => import('@capacitor-community/admob')
  return {
    async start() {
      const { AdMob, AdmobConsentStatus, BannerAdPluginEvents } = await load()
      await AdMob.initialize({ initializeForTesting: units.testing })
      await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => {
        for (const listener of heightListeners) listener(size.height)
      })
      let consent
      try {
        consent = await AdMob.requestConsentInfo()
        if (consent.status === AdmobConsentStatus.REQUIRED && consent.isConsentFormAvailable === true) {
          consent = await AdMob.showConsentForm()
        }
      } catch (e) {
        // Google's test app id has no consent messages set up, so the check itself fails there.
        // Test ads need no consent. With real ads: none now, and start() is tried again later.
        if (units.testing) return true
        throw e
      }
      // The plugin doesn't export this enum's runtime value; its REQUIRED member is the string below.
      privacyRequired = (consent.privacyOptionsRequirementStatus as string) === 'REQUIRED'
      return consent.canRequestAds
    },
    async showBanner(marginDp) {
      const { AdMob, BannerAdPosition, BannerAdSize } = await load()
      await AdMob.showBanner({
        adId: units.banner,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: Math.max(0, Math.round(marginDp)),
        isTesting: units.testing,
      })
    },
    async hideBanner() {
      const { AdMob } = await load()
      await AdMob.removeBanner()
    },
    async showInterstitial() {
      const { AdMob } = await load()
      await AdMob.prepareInterstitial({ adId: units.interstitial, isTesting: units.testing })
      await AdMob.showInterstitial()
    },
    async loadOpening() {
      const { AdMob } = await load()
      await AdMob.loadAppOpen({ adId: units.appOpen })
    },
    async showOpening() {
      const { AdMob } = await load()
      await AdMob.showAppOpen()
    },
    async loadReward() {
      const { AdMob } = await load()
      await AdMob.prepareRewardVideoAd({ adId: units.rewarded, isTesting: units.testing, immersiveMode: true })
    },
    async showReward() {
      const { AdMob, RewardAdPluginEvents } = await load()
      // The reward comes while the ad still covers the screen: play goes on once it's closed.
      let closed: () => void = () => undefined
      const gone = new Promise<void>((resolve) => (closed = resolve))
      const listener = await AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
        closed()
      })
      try {
        await AdMob.showRewardVideoAd()
        await gone
        return true
      } catch (e) {
        if ((e as { code?: string }).code === 'REWARDED_AD_CANCELLED') return false
        throw e
      } finally {
        void listener.remove()
      }
    },
    onBannerHeight(listener) {
      heightListeners.push(listener)
    },
    privacyOptionsRequired: () => privacyRequired,
    async showPrivacyOptions() {
      const { AdMob } = await load()
      await AdMob.showPrivacyOptionsForm()
    },
  }
}

/** Every call the app makes, for tests of the Android build in a browser. */
export interface AdCall {
  kind: 'banner' | 'hide' | 'interstitial' | 'opening' | 'reward'
  place?: BannerPlace
}

declare global {
  interface Window {
    __lapclickerAds?: AdCall[]
    /** What the next asked-for ad does in a browser test: watched unless set. */
    __lapclickerReward?: RewardResult
  }
}

/** `none`: no ad could be shown. */
export type RewardResult = 'earned' | 'skipped' | 'none'

type RecordingBackend = AdsBackend & { record(call: AdCall): void }

function recordingBackend(): RecordingBackend {
  const heightListeners: ((height: number) => void)[] = []
  return {
    record(call) {
      window.__lapclickerAds = [...(window.__lapclickerAds ?? []), call]
    },
    start: () => Promise.resolve(true),
    showBanner: () => {
      for (const listener of heightListeners) listener(50)
      return Promise.resolve()
    },
    hideBanner() {
      this.record({ kind: 'hide' })
      return Promise.resolve()
    },
    showInterstitial: () => Promise.resolve(),
    loadOpening: () => Promise.resolve(),
    showOpening: () => Promise.resolve(),
    loadReward: () => (window.__lapclickerReward === 'none' ? Promise.reject(new Error('no fill')) : Promise.resolve()),
    showReward: () => Promise.resolve(window.__lapclickerReward !== 'skipped'),
    onBannerHeight: (listener) => heightListeners.push(listener),
    privacyOptionsRequired: () => false,
    showPrivacyOptions: () => Promise.resolve(),
  }
}

const LAST_INTERSTITIAL_KEY = 'lapclicker.ads.lastInterstitial'

function readLast(): number | null {
  try {
    const value = Number(localStorage.getItem(LAST_INTERSTITIAL_KEY))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

function writeLast(at: number): void {
  try {
    localStorage.setItem(LAST_INTERSTITIAL_KEY, String(at))
  } catch {
    // Not remembered: the next start may show one sooner. Nothing breaks.
  }
}

/** Banner height in CSS px (= dp in the Android WebView), 0 while none is shown. */
export const useBannerHeight = /* @__PURE__ */ create<{ height: number; ready: boolean }>(() => ({ height: 0, ready: false }))

export class Ads {
  private ready: Promise<boolean> | null = null
  /** The banner the screen showing now asked for, and the one actually up. */
  private wanted: { place: BannerPlace; marginDp: number } | null = null
  private shown: { place: BannerPlace; marginDp: number } | null = null
  /** One banner change at a time, in order. */
  private changes: Promise<void> = Promise.resolve()
  private openingOnce: Promise<void> | null = null
  private lastHeight = 50

  constructor(
    private readonly backend: AdsBackend | null,
    private readonly now: () => number = Date.now,
  ) {
    backend?.onBannerHeight((h) => {
      this.lastHeight = h
      if (this.shown !== null && this.wanted !== null) useBannerHeight.setState({ height: h })
    })
  }

  get enabled(): boolean {
    return this.backend !== null
  }

  /** Consent and SDK start-up, until it succeeds once. Never throws: no ads is always a safe outcome. */
  start(): Promise<boolean> {
    if (this.backend === null) return Promise.resolve(false)
    this.ready ??= this.backend.start().then(
      (ok) => {
        useBannerHeight.setState({ ready: ok })
        return ok
      },
      () => {
        // For example offline at launch: ask again the next time an ad could show.
        this.ready = null
        return false
      },
    )
    return this.ready
  }

  /** Show the banner for a calm screen (marginDp = space below it, above the tab bar). */
  banner(place: BannerPlace, marginDp: number): Promise<void> {
    return this.want({ place, marginDp })
  }

  noBanner(): Promise<void> {
    return this.want(null)
  }

  private want(banner: { place: BannerPlace; marginDp: number } | null): Promise<void> {
    if (this.backend === null) return Promise.resolve()
    this.wanted = banner
    if (banner === null) useBannerHeight.setState({ height: 0 })
    this.changes = this.changes.then(() => this.matchBanner())
    return this.changes
  }

  /**
   * Make the banner match what the screen showing *now* wants. Starting ads takes a moment, and
   * the person may have moved on to a control screen meanwhile: it must not get the banner.
   */
  private async matchBanner(): Promise<void> {
    if (this.backend === null) return
    if (this.wanted !== null && !(await this.start())) return
    const wanted = this.wanted
    if (wanted?.place === this.shown?.place && wanted?.marginDp === this.shown?.marginDp) {
      if (wanted !== null) useBannerHeight.setState({ height: this.lastHeight })
      return
    }
    if (this.shown !== null) {
      this.shown = null
      try {
        await this.backend.hideBanner()
      } catch {
        // Already gone.
      }
    }
    if (wanted === null || this.wanted !== wanted) return
    this.shown = wanted
    useBannerHeight.setState({ height: this.lastHeight })
    this.record({ kind: 'banner', place: wanted.place })
    try {
      await this.backend.showBanner(wanted.marginDp)
    } catch {
      this.shown = null
      useBannerHeight.setState({ height: 0 })
    }
  }

  private due(reason: FullScreenReason): boolean {
    return this.backend !== null && mayShowFullScreen(reason, readLast(), this.now())
  }

  /** Whether this start may carry an ad, so the loading screen should wait for it a moment. */
  openingDue(): boolean {
    return this.due('opening')
  }

  /** The start-up ad. Resolves when the app may show its controls: ad closed, none, or too late. */
  opening(waitMs = OPENING_WAIT_MS): Promise<void> {
    this.openingOnce ??= this.showOpening(waitMs)
    return this.openingOnce
  }

  private async showOpening(waitMs: number): Promise<void> {
    const { backend } = this
    if (backend === null || !this.due('opening')) return
    const load = this.start()
      .then(async (ok) => {
        if (ok) await backend.loadOpening()
        return ok
      })
      .catch(() => false)
    const tooLate = new Promise<false>((resolve) => {
      setTimeout(() => {
        resolve(false)
      }, waitMs)
    })
    if (!(await Promise.race([load, tooLate]))) return
    writeLast(this.now())
    this.record({ kind: 'opening' })
    try {
      await backend.showOpening()
    } catch {
      // Couldn't show: straight on to the app.
    }
  }

  /** A full-screen ad right after a laptop was paired. */
  async afterPairing(): Promise<void> {
    if (this.backend === null || !this.due('paired')) return
    if (!(await this.start())) return
    writeLast(this.now())
    this.record({ kind: 'interstitial' })
    try {
      await this.backend.showInterstitial()
    } catch {
      // No ad available (offline, none to fill): carry on without one.
    }
  }

  /** A video ad, only ever after someone tapped a button that says what it gives. Never throws. */
  async reward(waitMs = REWARD_WAIT_MS): Promise<RewardResult> {
    const { backend } = this
    if (backend === null) return 'none'
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const tooLate = new Promise<false>((resolve) => {
        timer = setTimeout(() => {
          resolve(false)
        }, waitMs)
      })
      const load = this.start().then(async (ok) => {
        if (ok) await backend.loadReward()
        return ok
      })
      if (!(await Promise.race([load, tooLate]))) return 'none'
      this.record({ kind: 'reward' })
      return (await backend.showReward()) ? 'earned' : 'skipped'
    } catch {
      return 'none' // Offline, or none to show.
    } finally {
      clearTimeout(timer)
    }
  }

  privacyOptionsRequired(): boolean {
    return this.backend?.privacyOptionsRequired() ?? false
  }

  async showPrivacyOptions(): Promise<void> {
    await this.backend?.showPrivacyOptions()
  }

  private record(call: AdCall): void {
    if (this.backend !== null && 'record' in this.backend) (this.backend as RecordingBackend).record(call)
  }
}

function pickBackend(): AdsBackend | null {
  if (!__ANDROID__) return null
  return Capacitor.isNativePlatform() ? admobBackend() : recordingBackend()
}

export const ads = /* @__PURE__ */ new Ads(/* @__PURE__ */ pickBackend())
