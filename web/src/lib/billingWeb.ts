/**
 * Browser stand-in for Google Play Billing, used only when the Android build runs in a normal
 * browser (development and the Playwright tests). Tests set `window.__lapclickerBilling` before
 * the app loads: whether Premium is on sale, owned, and what the purchase screen answers.
 */
import { WebPlugin } from '@capacitor/core'
import type { LapClickerBillingPlugin, PremiumProduct, PurchaseResult } from './billing.ts'

declare global {
  interface Window {
    __lapclickerBilling?: { premium?: boolean; product?: PremiumProduct; answer?: PurchaseResult; managed?: number }
  }
}

export class LapClickerBillingWeb extends WebPlugin implements Omit<LapClickerBillingPlugin, 'addListener'> {
  private get fake() {
    window.__lapclickerBilling ??= {}
    return window.__lapclickerBilling
  }

  product(): Promise<PremiumProduct> {
    return Promise.resolve(this.fake.product ?? { available: true, price: 'AED 5.00', period: 'P1M' })
  }

  purchase(): Promise<{ result: PurchaseResult }> {
    const result = this.fake.answer ?? 'purchased'
    if (result === 'purchased') {
      this.fake.premium = true
      this.notifyListeners('premium', { premium: true })
    }
    return Promise.resolve({ result })
  }

  restore(): Promise<{ premium: boolean }> {
    return Promise.resolve({ premium: this.fake.premium === true })
  }

  manage(): Promise<void> {
    this.fake.managed = (this.fake.managed ?? 0) + 1
    return Promise.resolve()
  }
}
