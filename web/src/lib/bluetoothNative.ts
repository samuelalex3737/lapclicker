/**
 * The Android app's Bluetooth keyboard-and-mouse plugin
 * (android/app/src/main/java/.../LapClickerBluetoothPlugin.java). In a plain browser a recorder
 * (bluetoothWeb.ts) stands in for it, for development and the Playwright tests.
 */
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { HidReport } from './hid.ts'

export type BluetoothState =
  | 'off'
  | 'starting'
  /** This phone can't act as a Bluetooth keyboard (Android 8 or older, or the maker removed it). */
  | 'unsupported'
  /** Another app holds the phone's one keyboard role, or Android refused it for now. */
  | 'busy'
  | 'noPermission'
  | 'bluetoothOff'
  | 'ready'
  | 'connecting'
  | 'connected'

export interface BluetoothStatus {
  state: BluetoothState
  /** The name this phone shows in the laptop's Bluetooth list. */
  phoneName: string | null
  hostName: string | null
  hostAddress: string | null
  /** The last attempt to connect to a paired laptop didn't work. */
  connectFailed: boolean
}

export interface BluetoothHost {
  address: string
  name: string
}

export interface LapClickerBluetoothPlugin {
  /** Asks for permission and for Bluetooth to be turned on where needed, then takes the keyboard role. */
  start(options: { descriptor: string }): Promise<BluetoothStatus>
  stop(): Promise<void>
  /** Android asks the person, then other devices can see the phone for `seconds` (0 = refused). */
  makeVisible(): Promise<{ seconds: number }>
  /** Computers already paired with this phone. */
  hosts(): Promise<{ hosts: BluetoothHost[] }>
  connect(options: { address: string }): Promise<void>
  disconnect(): Promise<void>
  send(options: { reports: HidReport[]; important: boolean }): Promise<void>
  addListener(event: 'status', listener: (status: BluetoothStatus) => void): Promise<PluginListenerHandle>
}

let plugin: LapClickerBluetoothPlugin | null = null

export function lapclickerBluetooth(): LapClickerBluetoothPlugin {
  plugin ??= registerPlugin<LapClickerBluetoothPlugin>('LapClickerBluetooth', {
    web: () => import('./bluetoothWeb.ts').then((m) => new m.LapClickerBluetoothWeb()),
  })
  return plugin
}
