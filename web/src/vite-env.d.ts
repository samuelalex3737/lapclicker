/// <reference types="vite/client" />

/** The web app version, injected by vite.config.ts from package.json. */
declare const __APP_VERSION__: string

/** true in the Android app's build (vite --mode android), false in the page the laptop serves. */
declare const __ANDROID__: boolean

interface ImportMetaEnv {
  /** 'android' for the copy bundled into the Android app. */
  readonly VITE_TARGET?: 'android'
  /** Real AdMob ad unit ids, given only to release builds (test ids are used otherwise). */
  readonly VITE_ADMOB_BANNER_ID?: string
  readonly VITE_ADMOB_INTERSTITIAL_ID?: string
  readonly VITE_ADMOB_APP_OPEN_ID?: string
  readonly VITE_ADMOB_REWARDED_ID?: string
}
