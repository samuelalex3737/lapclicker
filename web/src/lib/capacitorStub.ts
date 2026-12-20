/**
 * Stand-in for @capacitor/core in the page the laptop serves (vite.config.ts aliases it there).
 * That build never runs Android code - every use sits behind __ANDROID__ - so these are never
 * called; the stub only keeps the real library (which sets up a global on load) out of it.
 */
export class WebPlugin {
  protected notifyListeners(): void {
    throw new Error('Capacitor is only part of the Android app')
  }
}

export const Capacitor = {
  isNativePlatform: (): boolean => false,
}

export function registerPlugin(): never {
  throw new Error('Capacitor is only part of the Android app')
}

export interface PluginListenerHandle {
  remove: () => Promise<void>
}
