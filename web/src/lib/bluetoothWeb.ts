/**
 * Browser stand-in for the Bluetooth plugin, used only when the Android build runs in a normal
 * browser (development and the Playwright tests). It records every report it is given in
 * `window.__lapclickerBluetooth.sent`; tests set `state` before start to see the other screens.
 */
import { WebPlugin } from '@capacitor/core'
import type { BluetoothHost, BluetoothState, BluetoothStatus, LapClickerBluetoothPlugin } from './bluetoothNative.ts'
import type { HidReport } from './hid.ts'

declare global {
  interface Window {
    __lapclickerBluetooth?: { state?: BluetoothState; hosts?: BluetoothHost[]; sent: HidReport[] }
  }
}

const READY: BluetoothStatus = {
  state: 'ready',
  phoneName: 'Test phone',
  hostName: null,
  hostAddress: null,
  connectFailed: false,
}

export class LapClickerBluetoothWeb extends WebPlugin implements Omit<LapClickerBluetoothPlugin, 'addListener'> {
  private get fake() {
    window.__lapclickerBluetooth ??= { sent: [] }
    return window.__lapclickerBluetooth
  }

  private update(status: BluetoothStatus): BluetoothStatus {
    this.notifyListeners('status', status)
    return status
  }

  start(): Promise<BluetoothStatus> {
    return Promise.resolve(this.update({ ...READY, state: this.fake.state ?? 'ready' }))
  }

  stop(): Promise<void> {
    this.update({ ...READY, state: 'off' })
    return Promise.resolve()
  }

  makeVisible(): Promise<{ seconds: number }> {
    return Promise.resolve({ seconds: 120 })
  }

  hosts(): Promise<{ hosts: BluetoothHost[] }> {
    return Promise.resolve({ hosts: this.fake.hosts ?? [] })
  }

  connect({ address }: { address: string }): Promise<void> {
    const host = this.fake.hosts?.find((h) => h.address === address)
    if (host === undefined) this.update({ ...READY, connectFailed: true })
    else this.update({ ...READY, state: 'connected', hostName: host.name, hostAddress: host.address })
    return Promise.resolve()
  }

  disconnect(): Promise<void> {
    this.update(READY)
    return Promise.resolve()
  }

  send({ reports }: { reports: HidReport[] }): Promise<void> {
    this.fake.sent.push(...reports)
    return Promise.resolve()
  }
}
