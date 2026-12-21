/**
 * Browser stand-in for the Android app's native plugin, used only when the Android build
 * runs in a normal browser (development and the Playwright tests). It is never part of the
 * installed app, which has the real plugin.
 *
 * - Discovery reports the laptops listed in `window.__lapclickerFakeLaptops` (set by tests).
 * - "Secure" storage is plain localStorage here: fine for development, never for real use.
 */
import { WebPlugin } from '@capacitor/core'
import type { FoundLaptop, LapClickerNativePlugin } from './native.ts'

declare global {
  interface Window {
    __lapclickerFakeLaptops?: FoundLaptop[]
    /** Every change of gamer mode's full screen, for the tests. */
    __lapclickerGameScreen?: boolean[]
  }
}

const PREFIX = 'lapclicker.dev-secure.'

export class LapClickerNativeWeb extends WebPlugin implements Omit<LapClickerNativePlugin, 'addListener'> {
  private timer: number | null = null

  startDiscovery(): Promise<void> {
    const announce = () => {
      for (const laptop of window.__lapclickerFakeLaptops ?? []) this.notifyListeners('laptopFound', laptop)
    }
    announce()
    this.timer ??= window.setInterval(announce, 1000)
    return Promise.resolve()
  }

  stopDiscovery(): Promise<void> {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
    return Promise.resolve()
  }

  gameScreen({ on }: { on: boolean }): Promise<void> {
    window.__lapclickerGameScreen = [...(window.__lapclickerGameScreen ?? []), on]
    return Promise.resolve()
  }

  secureGet({ key }: { key: string }): Promise<{ value: string | null }> {
    return Promise.resolve({ value: localStorage.getItem(PREFIX + key) })
  }

  secureSet({ key, value }: { key: string; value: string }): Promise<void> {
    localStorage.setItem(PREFIX + key, value)
    return Promise.resolve()
  }

  secureRemove({ key }: { key: string }): Promise<void> {
    localStorage.removeItem(PREFIX + key)
    return Promise.resolve()
  }
}
