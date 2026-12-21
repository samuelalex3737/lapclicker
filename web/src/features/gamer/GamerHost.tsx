/** Draws gamer mode over the whole app, and introduces it once to people who haven't seen it. */
import { useEffect, useState } from 'react'
import { bluetoothTarget, useBluetooth } from '../../store/bluetooth.ts'
import { stopGame, useGamer } from '../../store/gamer.ts'
import { usePremium } from '../../store/premium.ts'
import { client, useConnection } from '../../store/remote.ts'
import { useUi } from '../../store/ui.ts'
import { Button } from '../../ui/Button.tsx'
import { useOpenSheets } from '../../ui/openSheets.ts'
import { Sheet } from '../../ui/Sheet.tsx'
import { GamerArt } from './GamerArt.tsx'
import { GamerMode } from './GamerMode.tsx'

export function GamerHost() {
  const playing = useGamer((s) => s.playing)
  const wifi = useConnection((s) => s.status.kind === 'connected')
  const bluetooth = useBluetooth((s) => s.status.state === 'connected')

  // Without its laptop, Bluetooth mode shows its own connecting screen.
  useEffect(() => {
    if (playing === 'bluetooth' && !bluetooth) stopGame()
  }, [playing, bluetooth])

  if (playing === null) return null
  return <GamerMode key={playing} target={playing === 'wifi' ? client : bluetoothTarget} connected={playing === 'wifi' ? wifi : bluetooth} onClose={stopGame} />
}

const STARTS_KEY = 'lapclicker.starts'
const INTRO_KEY = 'lapclicker.gamerIntro'
const SETTLE_MS = 2500
let counted = false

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
    // Not remembered: the introduction stays away, as `starts` never grows either.
  }
}

/** Counts this start once, and returns how many there have been. */
function startCount(): number {
  const before = Number(read(STARTS_KEY) ?? '0') || 0
  if (counted) return before
  counted = true
  write(STARTS_KEY, String(before + 1))
  return before + 1
}

/** One time only, from the second start on: the first start is for pairing. */
export function GamerIntro() {
  const [due] = useState(() => startCount() >= 2 && read(INTRO_KEY) === null)
  const [open, setOpen] = useState(false)
  const connected = useConnection((s) => s.status.kind === 'connected')
  const owner = useConnection((s) => s.session?.role === 'owner')
  const premium = usePremium((s) => s.premium)
  const wanted = due && connected && owner && !premium

  useEffect(() => {
    if (!wanted) return
    const timer = setTimeout(() => {
      // Never on top of something else, nor in the middle of using the trackpad.
      if (useOpenSheets.getState().count > 0 || useGamer.getState().playing !== null || useUi.getState().tab === 'trackpad') return
      write(INTRO_KEY, '1')
      setOpen(true)
    }, SETTLE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [wanted])

  const close = () => {
    setOpen(false)
  }
  return (
    <Sheet open={open} title="New: gamer mode" onClose={close}>
      <div className="flex flex-col gap-4 short:gap-3 land:flex-row land:items-center">
        <GamerArt className="mx-auto w-full max-w-xs land:w-1/2" />
        <div className="flex flex-1 flex-col gap-4 short:gap-3">
          <p className="text-[var(--color-text-secondary)]">
            Play Valorant, Krunker and other games on your laptop with your phone: a stick to move, a pad to aim, and buttons you choose yourself. Watch a short ad and try it for 30 minutes.
          </p>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={close}>
              Not now
            </Button>
            <Button
              className="flex-1"
              variant="primary"
              onClick={() => {
                close()
                useUi.getState().showGames()
              }}
            >
              Show me
            </Button>
          </div>
        </div>
      </div>
    </Sheet>
  )
}
