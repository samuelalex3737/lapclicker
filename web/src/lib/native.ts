/**
 * The Android app's own native code (android/app/src/main/java/.../LapClickerNativePlugin.java):
 * finding laptops on the Wi-Fi (mDNS through Android's NsdManager) and storing the saved
 * laptops encrypted with a key kept in the Android Keystore.
 *
 * In a plain browser (development and tests of the Android build) a stand-in from
 * nativeWeb.ts is used instead.
 */
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/** A LapClicker laptop announced on the network, from the agent's mDNS TXT record. */
export interface FoundLaptop {
  agentId: string
  name: string
  host: string
  port: number
  https: boolean
}

export interface LapClickerNativePlugin {
  startDiscovery(): Promise<void>
  stopDiscovery(): Promise<void>
  addListener(event: 'laptopFound', listener: (laptop: FoundLaptop) => void): Promise<PluginListenerHandle>
  addListener(event: 'laptopLost', listener: (laptop: { agentId: string }) => void): Promise<PluginListenerHandle>
  /** Gamer mode's screen: sideways, full screen, awake, with Android's edge swipes left to the game. */
  gameScreen(options: { on: boolean }): Promise<void>
  secureGet(options: { key: string }): Promise<{ value: string | null }>
  secureSet(options: { key: string; value: string }): Promise<void>
  secureRemove(options: { key: string }): Promise<void>
}

let plugin: LapClickerNativePlugin | null = null

/** The plugin, registered on first use (so the browser build, which never uses it, drops it). */
export function lapclickerNative(): LapClickerNativePlugin {
  plugin ??= registerPlugin<LapClickerNativePlugin>('LapClickerNative', {
    web: () => import('./nativeWeb.ts').then((m) => new m.LapClickerNativeWeb()),
  })
  return plugin
}
