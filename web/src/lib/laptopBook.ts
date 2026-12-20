/**
 * The Android app's saved laptops. A browser page belongs to one laptop (the one that served
 * it); the app talks to any laptop it has paired with, and remembers each one by its fixed
 * id (`agentId`), so a new network address never means pairing again.
 *
 * Pure and synchronous: the app loads the saved data from secure storage before it starts,
 * and every change is handed to `persist` (which writes it back).
 */
import { z } from 'zod'
import type { CredentialStore, Credentials } from './credentials.ts'

/** A laptop found on the network (mDNS), or typed in by address. */
export interface Target {
  /** The laptop's fixed id; null for an address typed by hand, until the laptop says it. */
  agentId: string | null
  name: string
  host: string
  port: number
  https: boolean
}

const savedSchema = z.object({
  agentId: z.string().min(1).max(64),
  name: z.string().max(80),
  host: z.string().min(1).max(253),
  port: z.number().int().min(1).max(65535),
  https: z.boolean(),
  deviceId: z.string().min(1).max(64),
  token: z.string().min(1).max(128),
  lastUsedAt: z.number(),
})
export type SavedLaptop = z.infer<typeof savedSchema>

const bookSchema = z.object({
  laptops: z.array(savedSchema).max(50),
  current: z.string().nullable(),
})
export type BookData = z.infer<typeof bookSchema>

export const EMPTY_BOOK: BookData = { laptops: [], current: null }

/** Saved data, or an empty book when it is missing or damaged (never a crash). */
export function parseBook(raw: string | null): BookData {
  if (raw === null) return EMPTY_BOOK
  try {
    const parsed = bookSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : EMPTY_BOOK
  } catch {
    return EMPTY_BOOK
  }
}

/** Only private LAN or link-local IPv4 addresses, or a .local name, can be a laptop. */
export function isLaptopHost(host: string): boolean {
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.local$/i.test(host)) return true
  const parts = host.split('.').map(Number)
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return false
  const [a = 0, b = 0] = parts
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)
}

export class LaptopBook {
  private data: BookData
  /** Where the next pairing goes; not saved until the laptop accepts the code. */
  private pending: Target | null = null
  private readonly listeners = new Set<() => void>()

  constructor(
    initial: BookData = EMPTY_BOOK,
    private readonly persist: (data: BookData) => void = () => undefined,
    private readonly now: () => number = Date.now,
  ) {
    this.data = initial
  }

  hydrate(data: BookData): void {
    this.data = data
    this.changed(false)
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Saved laptops, most recently used first. */
  list(): SavedLaptop[] {
    return [...this.data.laptops].sort((a, b) => b.lastUsedAt - a.lastUsedAt)
  }

  current(): SavedLaptop | null {
    return this.data.laptops.find((l) => l.agentId === this.data.current) ?? null
  }

  /** The laptop the socket should talk to: a pairing in progress, else the current one. */
  target(): Target | null {
    return this.pending ?? this.current()
  }

  socketUrl(): string {
    const t = this.target()
    // No laptop yet: an address nothing answers, so the client simply shows it can't connect.
    if (t === null) return 'ws://0.0.0.0:9/ws'
    return `${t.https ? 'wss' : 'ws'}://${t.host}:${String(t.port)}/ws`
  }

  apiBase(): string {
    const t = this.target()
    return t === null ? '' : `${t.https ? 'https' : 'http'}://${t.host}:${String(t.port)}`
  }

  /** Switch to a saved laptop. */
  select(agentId: string): boolean {
    const laptop = this.data.laptops.find((l) => l.agentId === agentId)
    if (laptop === undefined) return false
    this.pending = null
    laptop.lastUsedAt = this.now()
    this.data = { ...this.data, current: agentId }
    this.changed()
    return true
  }

  /** Start pairing with a laptop that isn't saved (or must pair again). */
  beginPairing(target: Target): void {
    if (!isLaptopHost(target.host)) throw new Error('Not a laptop address on this Wi-Fi.')
    this.pending = { ...target }
    this.changed(false)
  }

  cancelPairing(): void {
    this.pending = null
    this.changed(false)
  }

  pairing(): Target | null {
    return this.pending
  }

  /**
   * The laptop accepted: save it under the id it reported (an address typed by hand learns
   * its id only now), replacing an older pairing with the same laptop.
   */
  paired(agentId: string | null, hostName: string, creds: Credentials): void {
    const t = this.pending ?? this.current()
    if (t === null) return
    const id = agentId ?? t.agentId
    if (id === null) return // an agent before 1.1 typed in by hand: nothing stable to save under
    const saved: SavedLaptop = {
      agentId: id,
      name: hostName || t.name,
      host: t.host,
      port: t.port,
      https: t.https,
      deviceId: creds.deviceId,
      token: creds.token,
      lastUsedAt: this.now(),
    }
    this.pending = null
    this.data = {
      laptops: [...this.data.laptops.filter((l) => l.agentId !== id), saved],
      current: id,
    }
    this.changed()
  }

  /**
   * A laptop announced itself on the network. A saved one at a new address is updated, so
   * the next reconnect goes to the right place. Returns true when the current laptop moved.
   */
  found(target: Target): boolean {
    if (target.agentId === null || !isLaptopHost(target.host)) return false
    const laptop = this.data.laptops.find((l) => l.agentId === target.agentId)
    if (laptop === undefined) return false
    if (laptop.host === target.host && laptop.port === target.port && laptop.https === target.https) return false
    laptop.host = target.host
    laptop.port = target.port
    laptop.https = target.https
    if (target.name) laptop.name = target.name
    this.changed()
    return laptop.agentId === this.data.current && this.pending === null
  }

  forget(agentId: string): void {
    this.data = {
      laptops: this.data.laptops.filter((l) => l.agentId !== agentId),
      current: this.data.current === agentId ? null : this.data.current,
    }
    this.changed()
  }

  /** The RemoteClient's view: the credentials of whichever laptop it is talking to now. */
  credentialStore(): CredentialStore {
    return {
      load: () => {
        if (this.pending !== null) return null
        const c = this.current()
        return c === null ? null : { deviceId: c.deviceId, token: c.token }
      },
      // Saving happens in paired(), which also knows the laptop's id and name.
      save: () => undefined,
      clear: () => {
        const c = this.current()
        if (c !== null && this.pending === null) this.forget(c.agentId)
      },
    }
  }

  private changed(save = true): void {
    if (save) this.persist(this.data)
    for (const listener of this.listeners) listener()
  }
}
