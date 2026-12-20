/**
 * Android app only: Bluetooth mode, where the phone is a plain Bluetooth keyboard and mouse and
 * the laptop needs no LapClicker software. Remembers the mode and the laptop's system.
 */
import { create } from 'zustand'
import { ads } from '../ads/ads.ts'
import { lapclickerBluetooth, type BluetoothHost, type BluetoothStatus } from '../lib/bluetoothNative.ts'
import { HidTarget, REPORT_DESCRIPTOR, toHex } from '../lib/hid.ts'
import type { HostOs } from '../lib/keys.ts'
import { useUi } from './ui.ts'

const ACTIVE_KEY = 'lapclicker.bluetooth.active'
const OS_KEY = 'lapclicker.bluetooth.os'
const KNOWN_KEY = 'lapclicker.bluetooth.known'
const TEASE_KEY = 'lapclicker.bluetooth.teaseHiddenAt'
/** A hidden tip comes back after a week. */
const TEASE_GAP_MS = 7 * 24 * 60 * 60 * 1000

const OFF: BluetoothStatus = { state: 'off', phoneName: null, hostName: null, hostAddress: null, connectFailed: false }

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not remembered; nothing else depends on it.
  }
}

function savedOs(): HostOs {
  const saved = read(OS_KEY)
  return saved === 'macos' || saved === 'linux' ? saved : 'windows'
}

interface BluetoothStore {
  /** The person chose Bluetooth mode (also kept for the next start). */
  active: boolean
  status: BluetoothStatus
  /** Computers already paired with this phone. */
  hosts: BluetoothHost[]
  /** A Bluetooth keyboard can't ask what it is connected to, so the person says. */
  os: HostOs
}

export const useBluetooth = /* @__PURE__ */ create<BluetoothStore>(() => ({
  active: read(ACTIVE_KEY) === '1',
  status: OFF,
  hosts: [],
  os: savedOs(),
}))

/** The trackpad's and keys' messages, sent as Bluetooth reports. */
export const bluetoothTarget = /* @__PURE__ */ new HidTarget(
  (batch) => {
    if (useBluetooth.getState().status.state !== 'connected') return
    lapclickerBluetooth()
      .send(batch)
      .catch(() => undefined)
  },
  () => useBluetooth.getState().os,
  (characters) => {
    useUi.getState().showToast('warn', `Can't type ${[...new Set(characters)].slice(0, 5).join(' ')} over Bluetooth.`)
  },
)

interface UpgradeStore {
  /** The "get the full remote" sheet. */
  open: boolean
  teaseHidden: boolean
  show: () => void
  close: () => void
  hideTease: () => void
}

/** Bluetooth mode's invitation to Wi-Fi mode (features/bluetooth/WifiUpgrade.tsx). */
export const useUpgrade = /* @__PURE__ */ create<UpgradeStore>((set) => ({
  open: false,
  teaseHidden: Date.now() - Number(read(TEASE_KEY) ?? 0) < TEASE_GAP_MS,
  show: () => {
    set({ open: true })
  },
  close: () => {
    set({ open: false })
  },
  hideTease: () => {
    write(TEASE_KEY, String(Date.now()))
    set({ teaseHidden: true })
  },
}))

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Open a page in the laptop's own browser without any program there: the phone, as its
 * keyboard, opens Windows' Run box (Win+R) and types the address. Only ever called with the
 * app's fixed download address, when the person taps the button.
 */
export async function openOnLaptop(url: string, target: Pick<HidTarget, 'send'>, wait = pause): Promise<void> {
  target.send('key.press', { key: 'r', modifiers: ['meta'] })
  await wait(700) // the Run box needs a moment to open
  target.send('key.text', { text: url })
  await wait(400)
  target.send('key.press', { key: 'enter', modifiers: [] })
}

/** True once per laptop: remembers the ones this phone has connected to. */
function isNew(address: string): boolean {
  const known = (read(KNOWN_KEY) ?? '').split(',').filter((a) => a !== '')
  if (known.includes(address)) return false
  write(KNOWN_KEY, [...known, address].slice(-20).join(','))
  return true
}

let listening: Promise<unknown> | null = null

function listen(): Promise<unknown> {
  listening ??= lapclickerBluetooth().addListener('status', (status) => {
    if (!useBluetooth.getState().active) return
    useBluetooth.setState({ status })
    if (status.state === 'ready') void refreshHosts()
    // The first connection to a laptop is this mode's pairing, with the same one ad after it.
    if (status.state === 'connected' && status.hostAddress !== null && isNew(status.hostAddress)) void ads.afterPairing()
  })
  return listening
}

async function refreshHosts(): Promise<void> {
  try {
    const { hosts } = await lapclickerBluetooth().hosts()
    useBluetooth.setState({ hosts })
  } catch {
    useBluetooth.setState({ hosts: [] })
  }
}

/** Enter Bluetooth mode (or try again after a refusal). Results arrive as status changes. */
export async function startBluetooth(): Promise<void> {
  write(ACTIVE_KEY, '1')
  useBluetooth.setState({ active: true, status: { ...OFF, state: 'starting' } })
  try {
    await listen()
    await lapclickerBluetooth().start({ descriptor: toHex(REPORT_DESCRIPTOR) })
  } catch {
    useBluetooth.setState({ status: { ...OFF, state: 'unsupported' } })
  }
}

/** Back to Wi-Fi mode. The laptop sees the keyboard disconnect. */
export function leaveBluetooth(): void {
  bluetoothTarget.release()
  write(ACTIVE_KEY, '0')
  useUpgrade.setState({ open: false })
  useBluetooth.setState({ active: false, status: OFF, hosts: [] })
  lapclickerBluetooth()
    .stop()
    .catch(() => undefined)
}

export function setBluetoothOs(os: HostOs): void {
  write(OS_KEY, os)
  useBluetooth.setState({ os })
}
