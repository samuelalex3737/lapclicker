/**
 * Whether this person has LapClicker Premium (gamer mode). Google Play is asked when the app
 * starts; the last answer is kept so gamer mode opens straight away, even offline.
 */
import { create } from 'zustand'
import { lapclickerBilling, type PremiumProduct } from '../lib/billing.ts'
import { useUi } from './ui.ts'

const KEY = 'lapclicker.premium'

/**
 * A copy for trying Premium before it's on sale: `VITE_PREMIUM_TEST=1 npm run build:android`.
 * The marker text is what android/app/build.gradle looks for to refuse a release build.
 */
export const PREMIUM_TEST = import.meta.env.VITE_PREMIUM_TEST === '1' ? 'lapclicker-premium-test-copy' : null

interface PremiumState {
  premium: boolean
  product: PremiumProduct | null
  busy: boolean
  error: string | null
  message: string | null
}

function remembered(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export const usePremium = create<PremiumState>(() => ({
  premium: __ANDROID__ && (PREMIUM_TEST !== null || remembered()),
  product: null,
  busy: false,
  error: null,
  message: null,
}))

function setPremium(premium: boolean): void {
  if (PREMIUM_TEST !== null) return
  usePremium.setState({ premium })
  try {
    localStorage.setItem(KEY, premium ? '1' : '0')
  } catch {
    // Not remembered: Play is asked again next time.
  }
}

let listening = false

/** Asks Play for the price and for an active subscription. Safe to call more than once. */
export async function startPremium(): Promise<void> {
  if (!__ANDROID__) return
  const billing = lapclickerBilling()
  if (!listening) {
    listening = true
    void billing.addListener('premium', (s) => {
      setPremium(s.premium)
    })
  }
  try {
    const [product, owned] = await Promise.all([billing.product(), billing.restore()])
    usePremium.setState({ product, error: null })
    setPremium(owned.premium)
  } catch {
    // No Play (or offline): keep the last answer, and say why there's no price.
    usePremium.setState({ product: { available: false } })
  }
}

export async function buyPremium(): Promise<void> {
  usePremium.setState({ busy: true, error: null, message: null })
  try {
    const { result } = await lapclickerBilling().purchase()
    if (result === 'purchased' || result === 'owned') {
      setPremium(true)
      // The offer gives way to the Start button, so the confirmation is a toast that stays a moment.
      useUi.getState().showToast('success', 'Premium is on. Have fun!')
    } else if (result === 'pending') {
      usePremium.setState({ message: 'Your payment is pending. Premium turns on once Google Play confirms it.' })
    }
  } catch (e) {
    usePremium.setState({ error: e instanceof Error && e.message !== '' ? e.message : "The purchase didn't go through." })
  } finally {
    usePremium.setState({ busy: false })
  }
}

export async function restorePremium(): Promise<void> {
  usePremium.setState({ busy: true, error: null, message: null })
  try {
    const { premium } = await lapclickerBilling().restore()
    setPremium(premium)
    usePremium.setState({ message: premium ? 'Premium is on.' : 'No Premium subscription was found on this Google account.' })
  } catch {
    usePremium.setState({ error: "Couldn't check with Google Play. Try again when you're online." })
  } finally {
    usePremium.setState({ busy: false })
  }
}

export function managePremium(): void {
  void lapclickerBilling().manage()
}
