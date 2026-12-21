/**
 * Bluetooth mode (Android app): the phone is an ordinary Bluetooth keyboard, mouse and media
 * remote, so the laptop needs no LapClicker software. This file holds the HID report descriptor
 * the laptop reads when it pairs, and the encoders for the reports it describes. The native
 * plugin (LapClickerBluetoothPlugin.java) only passes these bytes on.
 *
 * Keys are sent as positions on a US keyboard, like any USB keyboard: the laptop's own layout
 * decides the character, and characters a US keyboard has no key for can't be typed.
 */
import type { HostOs } from './keys.ts'
import type { ClientPayload, ClientType, HoldKeyName, KeyName, Modifier } from './protocol.ts'

export const REPORT_KEYBOARD = 1
export const REPORT_MOUSE = 2
export const REPORT_CONSUMER = 3

/** Bytes after the report id, per report. Checked against the descriptor in hid.test.ts. */
export const REPORT_SIZES: Record<number, number> = {
  [REPORT_KEYBOARD]: 8,
  [REPORT_MOUSE]: 7,
  [REPORT_CONSUMER]: 2,
}

export const REPORT_DESCRIPTOR: readonly number[] = [
  // Keyboard: 8 modifier bits, one reserved byte, up to 6 keys.
  0x05, 0x01, 0x09, 0x06, 0xa1, 0x01, 0x85, REPORT_KEYBOARD,
  0x05, 0x07, 0x19, 0xe0, 0x29, 0xe7, 0x15, 0x00, 0x25, 0x01, 0x75, 0x01, 0x95, 0x08, 0x81, 0x02,
  0x75, 0x08, 0x95, 0x01, 0x81, 0x01,
  0x19, 0x00, 0x2a, 0xff, 0x00, 0x15, 0x00, 0x26, 0xff, 0x00, 0x75, 0x08, 0x95, 0x06, 0x81, 0x00,
  0xc0,
  // Mouse: 3 buttons, 16-bit relative x and y, wheel, sideways wheel (AC Pan).
  0x05, 0x01, 0x09, 0x02, 0xa1, 0x01, 0x85, REPORT_MOUSE, 0x09, 0x01, 0xa1, 0x00,
  0x05, 0x09, 0x19, 0x01, 0x29, 0x03, 0x15, 0x00, 0x25, 0x01, 0x75, 0x01, 0x95, 0x03, 0x81, 0x02,
  0x75, 0x05, 0x95, 0x01, 0x81, 0x01,
  0x05, 0x01, 0x09, 0x30, 0x09, 0x31, 0x16, 0x01, 0x80, 0x26, 0xff, 0x7f, 0x75, 0x10, 0x95, 0x02, 0x81, 0x06,
  0x09, 0x38, 0x15, 0x81, 0x25, 0x7f, 0x75, 0x08, 0x95, 0x01, 0x81, 0x06,
  0x05, 0x0c, 0x0a, 0x38, 0x02, 0x95, 0x01, 0x81, 0x06,
  0xc0, 0xc0,
  // Media keys: one consumer-control usage at a time.
  0x05, 0x0c, 0x09, 0x01, 0xa1, 0x01, 0x85, REPORT_CONSUMER,
  0x15, 0x00, 0x26, 0xff, 0x03, 0x19, 0x00, 0x2a, 0xff, 0x03, 0x75, 0x10, 0x95, 0x01, 0x81, 0x00,
  0xc0,
]

/** One report: its id and its bytes as hex (what the Capacitor bridge carries). */
export interface HidReport {
  id: number
  data: string
}

export function toHex(bytes: readonly number[]): string {
  return bytes.map((b) => (b & 0xff).toString(16).padStart(2, '0')).join('')
}

const MODIFIER_BITS: Record<Modifier, number> = { ctrl: 0x01, shift: 0x02, alt: 0x04, meta: 0x08 }

const CONSUMER_USAGES: Partial<Record<KeyName, number>> = {
  media_play_pause: 0xcd,
  media_next: 0xb5,
  media_prev: 0xb6,
  volume_up: 0xe9,
  volume_down: 0xea,
  volume_mute: 0xe2,
}

const NAMED_USAGES: Partial<Record<KeyName, number>> = {
  enter: 0x28,
  esc: 0x29,
  backspace: 0x2a,
  tab: 0x2b,
  space: 0x2c,
  '-': 0x2d,
  '=': 0x2e,
  '[': 0x2f,
  ']': 0x30,
  '\\': 0x31,
  ';': 0x33,
  "'": 0x34,
  '`': 0x35,
  ',': 0x36,
  '.': 0x37,
  '/': 0x38,
  capslock: 0x39,
  printscreen: 0x46,
  insert: 0x49,
  home: 0x4a,
  pageup: 0x4b,
  delete: 0x4c,
  end: 0x4d,
  pagedown: 0x4e,
  right: 0x4f,
  left: 0x50,
  down: 0x51,
  up: 0x52,
  menu: 0x65,
}

/** The keyboard usage for a protocol key name, or null for media keys. */
export function keyUsage(key: KeyName): number | null {
  if (/^[a-z]$/.test(key)) return 0x04 + key.charCodeAt(0) - 97
  if (/^[1-9]$/.test(key)) return 0x1e + Number(key) - 1
  if (key === '0') return 0x27
  const f = /^f(\d+)$/.exec(key)
  if (f !== null) {
    const n = Number(f[1])
    if (n >= 1 && n <= 12) return 0x3a + n - 1
    if (n >= 13 && n <= 24) return 0x68 + n - 13
  }
  return NAMED_USAGES[key] ?? null
}

const SHIFTED: Record<string, string> = {
  '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
  _: '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '~': '`', '<': ',', '>': '.', '?': '/',
}

/** Phone keyboards like to insert these; a plain one means the same. */
const PLAIN: Record<string, string> = { '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u00a0': ' ' }

/** The key and modifiers that type one character on a US keyboard, or null if there are none. */
export function charStroke(raw: string): { usage: number; modifiers: number } | null {
  const c = PLAIN[raw] ?? raw
  if (c === '\n') return { usage: 0x28, modifiers: 0 }
  if (c === '\t') return { usage: 0x2b, modifiers: 0 }
  if (c === ' ') return { usage: 0x2c, modifiers: 0 }
  const shift = /^[A-Z]$/.test(c) || Object.hasOwn(SHIFTED, c)
  const base = SHIFTED[c] ?? c.toLowerCase()
  if (!/^[a-z0-9`\-=[\]\\;',./]$/.test(base)) return null
  const usage = keyUsage(base)
  return usage === null ? null : { usage, modifiers: shift ? MODIFIER_BITS.shift : 0 }
}

function keyboardReport(modifiers: number, usage: number): HidReport {
  return { id: REPORT_KEYBOARD, data: toHex([modifiers, 0, usage, 0, 0, 0, 0, 0]) }
}

/** Keys held at once (games): modifier bits plus up to six keys, the standard for keyboards. */
export function heldReport(modifiers: number, usages: readonly number[]): HidReport {
  const keys = [...usages.slice(0, 6), 0, 0, 0, 0, 0, 0].slice(0, 6)
  return { id: REPORT_KEYBOARD, data: toHex([modifiers, 0, ...keys]) }
}

const HOLD_MODIFIER_BITS: Partial<Record<HoldKeyName, number>> = { ctrl: 0x01, shift: 0x02, alt: 0x04 }

const KEYS_UP = keyboardReport(0, 0)

/** Press and release one key, with its modifiers. */
export function keyReports(key: KeyName, modifiers: readonly Modifier[]): HidReport[] {
  const consumer = CONSUMER_USAGES[key]
  if (consumer !== undefined) {
    return [consumerReport(consumer), consumerReport(0)]
  }
  const usage = keyUsage(key)
  if (usage === null) return []
  const bits = modifiers.reduce((all, m) => all | MODIFIER_BITS[m], 0)
  return [keyboardReport(bits, usage), KEYS_UP]
}

function consumerReport(usage: number): HidReport {
  return { id: REPORT_CONSUMER, data: toHex([usage & 0xff, usage >> 8]) }
}

export function textReports(text: string): { reports: HidReport[]; skipped: string[] } {
  const reports: HidReport[] = []
  const skipped: string[] = []
  for (const c of text.replace(/\r\n?/g, '\n')) {
    const stroke = charStroke(c)
    if (stroke === null) skipped.push(c)
    else reports.push(keyboardReport(stroke.modifiers, stroke.usage), KEYS_UP)
  }
  return { reports, skipped }
}

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, Math.trunc(value)))
}

export function mouseReport(buttons: number, dx: number, dy: number, wheel = 0, pan = 0): HidReport {
  const x = clamp(dx, 32767)
  const y = clamp(dy, 32767)
  return { id: REPORT_MOUSE, data: toHex([buttons, x, x >> 8, y, y >> 8, clamp(wheel, 127), clamp(pan, 127)]) }
}

/** Everything released: nothing may stay held when the app closes or the link drops. */
export function releaseReports(): HidReport[] {
  return [KEYS_UP, mouseReport(0, 0, 0), consumerReport(0)]
}

const BUTTON_BITS = { left: 1, right: 2, middle: 4 } as const

export interface HidBatch {
  reports: HidReport[]
  /** Retried until it goes out: a lost key-up or button-up would leave it held on the laptop. */
  important: boolean
}

/**
 * Takes the same messages the trackpad and keys send to the laptop program and turns them
 * into Bluetooth reports, so both modes share one set of controls.
 */
export class HidTarget {
  private buttons = 0
  private wheel = 0
  private pan = 0
  /** Keys held for a game (key.down): modifier bits and up to six other keys. */
  private heldModifiers = 0
  private held: number[] = []

  constructor(
    private readonly emit: (batch: HidBatch) => void,
    private readonly os: () => HostOs,
    private readonly onSkipped: (characters: string[]) => void = () => undefined,
  ) {}

  readonly send = <T extends ClientType>(type: T, payload: ClientPayload<T>): string | null => {
    // One switch over a union is clearer than a generic table; `type` decides the payload.
    const message = { type, payload } as { [K in ClientType]: { type: K; payload: ClientPayload<K> } }[ClientType]
    switch (message.type) {
      case 'input.move':
        this.motion(message.payload.dx, message.payload.dy)
        break
      case 'input.scroll':
        this.scroll(message.payload.dx, message.payload.dy)
        break
      case 'input.down':
        this.setButtons(this.buttons | BUTTON_BITS[message.payload.button])
        break
      case 'input.up':
        this.setButtons(this.buttons & ~BUTTON_BITS[message.payload.button])
        break
      case 'input.click': {
        const bit = BUTTON_BITS[message.payload.button]
        this.keys([mouseReport(this.buttons | bit, 0, 0), mouseReport(this.buttons & ~bit, 0, 0)])
        this.buttons &= ~bit
        break
      }
      case 'input.zoom':
        this.keys(keyReports(message.payload.dir === 'in' ? '=' : '-', [this.os() === 'macos' ? 'meta' : 'ctrl']))
        break
      case 'key.press':
        this.keys(keyReports(message.payload.key, message.payload.modifiers ?? []))
        this.restoreHeld()
        break
      case 'key.text': {
        const { reports, skipped } = textReports(message.payload.text)
        this.keys(reports)
        this.restoreHeld()
        if (skipped.length > 0) this.onSkipped(skipped)
        break
      }
      case 'key.down':
        this.hold(message.payload.key, true)
        break
      case 'key.up':
        this.hold(message.payload.key, false)
        break
      default:
        // Everything else (volume level, preview, launcher...) needs the laptop program.
        return null
    }
    return 'bluetooth'
  }

  /** Let go of everything, for example before leaving Bluetooth mode. */
  release(): void {
    this.buttons = 0
    this.wheel = 0
    this.pan = 0
    this.heldModifiers = 0
    this.held = []
    this.keys(releaseReports())
  }

  private hold(key: HoldKeyName, down: boolean): void {
    const bit = HOLD_MODIFIER_BITS[key]
    const before = `${String(this.heldModifiers)}:${this.held.join(',')}`
    if (bit !== undefined) {
      this.heldModifiers = down ? this.heldModifiers | bit : this.heldModifiers & ~bit
    } else {
      const usage = keyUsage(key)
      if (usage === null) return
      if (!down) this.held = this.held.filter((u) => u !== usage)
      else if (!this.held.includes(usage) && this.held.length < 6) this.held = [...this.held, usage]
    }
    // key.down is repeated while a key stays held: only a change is sent.
    if (`${String(this.heldModifiers)}:${this.held.join(',')}` !== before) {
      this.keys([heldReport(this.heldModifiers, this.held)])
    }
  }

  /** A tap ends with every key up: put back the keys a game is still holding. */
  private restoreHeld(): void {
    if (this.heldModifiers !== 0 || this.held.length > 0) this.keys([heldReport(this.heldModifiers, this.held)])
  }

  private keys(reports: HidReport[]): void {
    if (reports.length > 0) this.emit({ reports, important: true })
  }

  private motion(dx: number, dy: number): void {
    if (Math.trunc(dx) === 0 && Math.trunc(dy) === 0) return
    this.emit({ reports: [mouseReport(this.buttons, dx, dy)], important: false })
  }

  private setButtons(buttons: number): void {
    this.buttons = buttons
    this.keys([mouseReport(buttons, 0, 0)])
  }

  /** Wheels count whole notches, so part-notches add up until there is one to send. */
  private scroll(dx: number, dy: number): void {
    this.pan += dx
    // LapClicker: dy > 0 shows what is further down. HID: a positive wheel scrolls up.
    this.wheel -= dy
    const wheel = clamp(this.wheel + Math.sign(this.wheel) * 1e-6, 127)
    const pan = clamp(this.pan + Math.sign(this.pan) * 1e-6, 127)
    if (wheel === 0 && pan === 0) return
    this.wheel -= wheel
    this.pan -= pan
    this.emit({ reports: [mouseReport(this.buttons, 0, 0, wheel, pan)], important: false })
  }
}
