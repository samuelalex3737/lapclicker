/**
 * Bluetooth mode's invitation to Wi-Fi mode: what it adds, and the way there. When LapClicker is
 * already running on a laptop nearby it is one tap; otherwise it explains the free download.
 */
import { AppWindow, ChevronRight, FileUp, MonitorPlay, Music2, PhoneCall, ScreenShare, Volume2, Wifi, X, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { DOWNLOAD_LABEL, DOWNLOAD_URL } from '../../lib/site.ts'
import { bluetoothTarget, leaveBluetooth, openOnLaptop, useBluetooth, useUpgrade } from '../../store/bluetooth.ts'
import { book, useBook, useFound } from '../../store/laptops.ts'
import { Button, IconButton } from '../../ui/Button.tsx'
import { Card } from '../../ui/primitives.tsx'
import { Sheet } from '../../ui/Sheet.tsx'

const EXTRAS: { Icon: LucideIcon; text: string }[] = [
  { Icon: ScreenShare, text: "See your laptop's screen" },
  { Icon: AppWindow, text: 'Open apps and sites' },
  { Icon: Music2, text: "See what's playing" },
  { Icon: Volume2, text: 'Set the exact volume' },
  { Icon: FileUp, text: 'Send photos and files' },
  { Icon: PhoneCall, text: 'Video call buttons' },
]

export function Extras() {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-2.5 short:gap-y-1.5">
      {EXTRAS.map(({ Icon, text }) => (
        <li key={text} className="flex items-center gap-2 text-sm leading-tight">
          <Icon className="h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
          {text}
        </li>
      ))}
    </ul>
  )
}

/** One line on each control tab saying what Wi-Fi mode would add right there. */
export function WifiTease({ text }: { text: string }) {
  const hidden = useUpgrade((s) => s.teaseHidden)
  if (hidden) return null
  return (
    <div className="flex shrink-0 items-center rounded-full bg-[var(--color-surface)] pl-1 ring-1 ring-inset ring-[var(--color-line)]">
      <button
        type="button"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full pl-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
        onClick={() => {
          useUpgrade.getState().show()
        }}
      >
        <Wifi className="h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{text}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--color-text-secondary)]" aria-hidden="true" />
      </button>
      <IconButton
        label="Hide this tip"
        variant="plain"
        onClick={() => {
          useUpgrade.getState().hideTease()
        }}
      >
        <X className="h-4 w-4" />
      </IconButton>
    </div>
  )
}

/** A laptop running LapClicker on this Wi-Fi right now, preferring one already paired. */
function useReadyLaptop() {
  const found = useFound((s) => s.found)
  const saved = useBook((s) => s.laptops)
  const paired = saved.find((l) => found.some((f) => f.agentId === l.agentId))
  if (paired !== undefined) return { name: paired.name, go: () => book.select(paired.agentId) }
  const fresh = found[0]
  if (fresh === undefined) return null
  return {
    name: fresh.name,
    go: () => {
      book.beginPairing(fresh)
    },
  }
}

function DownloadSteps() {
  const os = useBluetooth((s) => s.os)
  const [opening, setOpening] = useState(false)
  return (
    <>
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-[var(--color-text-secondary)]">
        <li>
          On the laptop, get the free LapClicker program from{' '}
          <strong className="break-words text-[var(--color-text)] select-text">{DOWNLOAD_LABEL}</strong>
        </li>
        <li>Open it, and keep the laptop and this phone on the same Wi-Fi.</li>
        <li>Come back here. This page notices it by itself.</li>
      </ol>
      {/* Typed through the keyboard the phone already is: Windows' Run box, then the address. */}
      {os === 'windows' && (
        <Button
          variant="primary"
          size="lg"
          disabled={opening}
          onClick={() => {
            setOpening(true)
            void openOnLaptop(DOWNLOAD_URL, bluetoothTarget).finally(() => {
              setOpening(false)
            })
          }}
        >
          {opening ? 'Opening...' : 'Open the page on my laptop'}
        </Button>
      )}
      <p role="status" className="text-center text-xs text-[var(--color-text-tertiary)]">
        Looking for LapClicker on this Wi-Fi...
      </p>
    </>
  )
}

export function UpgradeSheet() {
  const open = useUpgrade((s) => s.open)
  const close = useUpgrade((s) => s.close)
  const ready = useReadyLaptop()
  const hasSaved = useBook((s) => s.current !== null)
  return (
    <Sheet open={open} title="Get the full remote with Wi-Fi" onClose={close}>
      <div className="flex flex-col gap-4">
        <Extras />
        {ready !== null ? (
          <Card className="flex flex-col gap-3">
            <p className="text-sm">
              <strong>{ready.name}</strong> is running LapClicker on this Wi-Fi. You&apos;re ready to switch.
            </p>
            <Button
              variant="primary"
              size="lg"
              icon={<Wifi className="h-5 w-5" aria-hidden="true" />}
              onClick={() => {
                ready.go()
                leaveBluetooth()
              }}
            >
              Switch to Wi-Fi
            </Button>
          </Card>
        ) : (
          <DownloadSteps />
        )}
        {/* For networks that hide devices: the laptop list also takes an address. */}
        {ready === null && (
          <Button variant="ghost" onClick={leaveBluetooth}>
            {hasSaved ? 'Try Wi-Fi anyway' : 'I already have it'}
          </Button>
        )}
      </div>
    </Sheet>
  )
}

/** The Laptop tab's main card. */
export function UpgradeCard() {
  return (
    <Card className="flex flex-col gap-3 ring-[var(--color-accent)] short:gap-2.5 short:p-3">
      <div className="flex items-center gap-2">
        <MonitorPlay className="h-5 w-5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
        <h2 className="font-semibold">Get the full remote with Wi-Fi</h2>
      </div>
      <Extras />
      <Button
        variant="primary"
        icon={<Wifi className="h-5 w-5" aria-hidden="true" />}
        onClick={() => {
          useUpgrade.getState().show()
        }}
      >
        Switch to Wi-Fi
      </Button>
    </Card>
  )
}
