/**
 * Android app: choose the laptop to control. Laptops announcing themselves on the Wi-Fi show
 * up by themselves; saved ones connect straight away; a new one pairs by scanning its QR code, or
 * with the 6-digit code from its tray or dashboard. An address can be typed in for networks that hide devices.
 */
import { Bluetooth, Laptop, Plus, ScanQrCode, Wifi } from 'lucide-react'
import { useEffect, useState, type SyntheticEvent } from 'react'
import { isLaptopHost, type Target } from '../../lib/laptopBook.ts'
import type { PairLink } from '../../lib/pairLink.ts'
import { client, useConnection } from '../../store/remote.ts'
import { startBluetooth } from '../../store/bluetooth.ts'
import { book, useBook, useFound } from '../../store/laptops.ts'
import { Button } from '../../ui/Button.tsx'
import { Logo } from '../../ui/Logo.tsx'
import { Card } from '../../ui/primitives.tsx'
import { PairScreen } from '../pairing/PairScreen.tsx'
import { BannerSlot } from '../../ads/BannerSlot.tsx'
import { ScanQr } from './ScanQr.tsx'

const DEFAULT_PORT = 7777
/** A laptop on the same Wi-Fi answers at once; Android alone would wait for minutes. */
const PAIR_WAIT_MS = 10_000

function AddByAddress({ onPick, onCancel }: { onPick: (t: Target) => void; onCancel: () => void }) {
  const [host, setHost] = useState('')
  const [port, setPort] = useState(String(DEFAULT_PORT))
  const portNumber = Number(port)
  const valid = isLaptopHost(host.trim()) && Number.isInteger(portNumber) && portNumber >= 1 && portNumber <= 65535
  const submit = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (valid) onPick({ agentId: null, name: host.trim(), host: host.trim(), port: portNumber, https: false })
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <label className="flex flex-col gap-1.5 text-left">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">Laptop address</span>
        <input
          value={host}
          onChange={(e) => {
            setHost(e.target.value.replace(/\s/g, ''))
          }}
          inputMode="decimal"
          placeholder="192.168.1.33"
          className="min-h-12 rounded-[var(--radius-control)] bg-[var(--color-surface)] px-4 text-base ring-1 ring-inset ring-[var(--color-line)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-left">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">Port</span>
        <input
          value={port}
          onChange={(e) => {
            setPort(e.target.value.replace(/\D/g, '').slice(0, 5))
          }}
          inputMode="numeric"
          className="min-h-12 rounded-[var(--radius-control)] bg-[var(--color-surface)] px-4 text-base ring-1 ring-inset ring-[var(--color-line)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
        />
      </label>
      <p className="text-sm text-[var(--color-text-secondary)]">
        The address is in the LapClicker dashboard on the laptop, under Pair a phone.
      </p>
      <div className="flex gap-2">
        <Button type="button" variant="ghost" className="flex-1" onClick={onCancel}>
          Back
        </Button>
        <Button type="submit" variant="primary" className="flex-1" disabled={!valid}>
          Next
        </Button>
      </div>
    </form>
  )
}

export function PickLaptop({ onClose }: { onClose?: (() => void) | undefined }) {
  const { laptops, current, pairing } = useBook()
  const found = useFound((s) => s.found)
  const status = useConnection((s) => s.status)
  const [adding, setAdding] = useState(false)
  const [scanning, setScanning] = useState(false)
  /** The address a code was last sent to, to tell "no answer" from "nothing tried yet". */
  const [triedHost, setTriedHost] = useState<string | null>(null)

  const waiting = pairing !== null && status.kind === 'pairing'
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => {
      client.restart()
    }, PAIR_WAIT_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [waiting])

  const pair = (host: string, code: string) => {
    setTriedHost(host)
    client.pair(code)
  }
  const scan = () => {
    setScanning(true)
  }
  const scanned = ({ target, code }: PairLink) => {
    setScanning(false)
    // Seen on the Wi-Fi too: then its name and id are known already.
    book.beginPairing(found.find((f) => f.host === target.host && f.port === target.port) ?? target)
    pair(target.host, code)
  }

  if (scanning) {
    return (
      <ScanQr
        onFound={scanned}
        onClose={() => {
          setScanning(false)
        }}
      />
    )
  }

  if (pairing !== null) {
    return (
      <PairScreen
        title={`Pair with ${pairing.name}`}
        hint="Type the 6-digit code from LapClicker on the laptop: tray icon, then Pair a phone."
        problem={status.kind === 'unpaired' && triedHost === pairing.host ? "The laptop didn't answer. Check that LapClicker is running on it and that both are on the same Wi-Fi." : null}
        onScan={scan}
        error={status.kind === 'unpaired' ? status.error : null}
        busy={status.kind === 'pairing'}
        onPair={(code) => {
          pair(pairing.host, code)
        }}
        onCancel={() => {
          setTriedHost(null)
          book.cancelPairing()
          client.restart()
        }}
      />
    )
  }

  if (adding) {
    return (
      <AddByAddress
        onPick={(target) => {
          setAdding(false)
          setTriedHost(null)
          book.beginPairing(target)
        }}
        onCancel={() => {
          setAdding(false)
        }}
      />
    )
  }

  const savedIds = new Set(laptops.map((l) => l.agentId))
  const newOnes = found.filter((f) => !savedIds.has(f.agentId))
  const online = new Set(found.map((f) => f.agentId))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo size={56} />
        <h1 className="text-2xl font-semibold tracking-tight">Choose a laptop</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          For everything, run LapClicker on the laptop, on the same Wi-Fi as this phone.
        </p>
      </div>

      <Button variant="primary" size="lg" icon={<ScanQrCode className="h-5 w-5" aria-hidden="true" />} onClick={scan}>
        Scan QR code
      </Button>

      {laptops.length > 0 && (
        <section aria-label="Your laptops" className="flex flex-col gap-2">
          {laptops.map((l) => (
            <button
              key={l.agentId}
              type="button"
              className="flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] bg-[var(--color-surface)] px-4 py-3 text-left ring-1 ring-inset ring-[var(--color-line)] active:bg-[var(--color-surface-strong)]"
              onClick={() => {
                book.select(l.agentId)
                client.restart()
                onClose?.()
              }}
            >
              <Laptop className="h-6 w-6 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{l.name}</span>
                <span className="block text-sm text-[var(--color-text-secondary)]">
                  {current?.agentId === l.agentId ? 'Last used' : online.has(l.agentId) ? 'On this Wi-Fi' : 'Paired'}
                </span>
              </span>
            </button>
          ))}
        </section>
      )}

      <section aria-label="Found on this Wi-Fi" className="flex flex-col gap-2">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
          <Wifi className="h-4 w-4" aria-hidden="true" /> On this Wi-Fi
        </h2>
        {newOnes.length === 0 ? (
          <Card className="p-3">
            <p className="text-sm text-[var(--color-text-secondary)]">
              {laptops.length > 0 ? 'No other laptops found.' : 'Looking for laptops running LapClicker...'}
            </p>
          </Card>
        ) : (
          newOnes.map((f) => (
            <button
              key={f.agentId}
              type="button"
              className="flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] bg-[var(--color-surface)] px-4 py-3 text-left ring-1 ring-inset ring-[var(--color-line)] active:bg-[var(--color-surface-strong)]"
              onClick={() => {
                setTriedHost(null)
                book.beginPairing(f)
              }}
            >
              <Laptop className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{f.name}</span>
                <span className="block text-sm text-[var(--color-text-secondary)]">Tap to pair</span>
              </span>
            </button>
          ))
        )}
      </section>

      <section aria-label="Without installing anything" className="flex flex-col gap-2">
        <button
          type="button"
          className="flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] bg-[var(--color-surface)] px-4 py-3 text-left ring-1 ring-inset ring-[var(--color-line)] active:bg-[var(--color-surface-strong)]"
          onClick={() => {
            void startBluetooth()
          }}
        >
          <Bluetooth className="h-6 w-6 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Use Bluetooth</span>
            <span className="block text-sm text-[var(--color-text-secondary)]">
              Mouse, keyboard and media keys. Nothing to install on the laptop.
            </span>
          </span>
        </button>
      </section>

      <Button
        variant="ghost"
        icon={<Plus className="h-4 w-4" aria-hidden="true" />}
        onClick={() => {
          setAdding(true)
        }}
      >
        Add by address
      </Button>
      {onClose !== undefined && (
        <Button variant="secondary" onClick={onClose}>
          Back
        </Button>
      )}
      <BannerSlot place="picker" />
    </div>
  )
}
