/**
 * LapClicker Premium in the Android app: a monthly subscription through Google Play Billing
 * (android/.../LapClickerBillingPlugin.java). In a plain browser a stand-in plays the part
 * (billingWeb.ts), so screens and tests work without Google Play.
 */
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export interface PremiumProduct {
  /** False until the subscription exists in Play Console and Play offers it to this person. */
  available: boolean
  /** As Play formats it for this person, such as "AED 5.00". */
  price?: string
  /** ISO 8601 period: P1M is a month. */
  period?: string
  /** A free trial this person may take, such as P1W. */
  trial?: string
}

export type PurchaseResult = 'purchased' | 'pending' | 'cancelled' | 'owned'

export interface LapClickerBillingPlugin {
  product(): Promise<PremiumProduct>
  purchase(): Promise<{ result: PurchaseResult }>
  /** Asks Play whether this person has an active subscription. */
  restore(): Promise<{ premium: boolean }>
  /** Opens Play's subscriptions page, to cancel or change the payment method. */
  manage(): Promise<void>
  addListener(event: 'premium', listener: (state: { premium: boolean }) => void): Promise<PluginListenerHandle>
}

let plugin: LapClickerBillingPlugin | null = null

export function lapclickerBilling(): LapClickerBillingPlugin {
  plugin ??= registerPlugin<LapClickerBillingPlugin>('LapClickerBilling', {
    web: () => import('./billingWeb.ts').then((m) => new m.LapClickerBillingWeb()),
  })
  return plugin
}

/** "P1W" as words, for "7 days free". */
export function periodWords(period: string | undefined): string | null {
  const match = /^P(\d+)([DWMY])$/.exec(period ?? '')
  if (match === null) return null
  const n = Number(match[1])
  const unit = match[2] === 'W' ? 7 : 1
  if (match[2] === 'D' || match[2] === 'W') return `${String(n * unit)} day${n * unit === 1 ? '' : 's'}`
  return match[2] === 'M' ? `${String(n)} month${n === 1 ? '' : 's'}` : `${String(n)} year${n === 1 ? '' : 's'}`
}
