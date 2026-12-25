/**
 * Gamer mode (Premium, Android app): a movement stick on the left, a look pad on the right that
 * moves the mouse, and buttons for shooting, aiming, jumping, crouching and as many extras as the
 * person wants. Each control follows its own finger, so moving, aiming and shooting work at once.
 * Scope stays on after a tap, so the same thumb can then aim and shoot.
 *
 * Over Wi-Fi it sends key.down / key.up and the mouse messages; in Bluetooth mode the same
 * messages become a real keyboard and mouse (HidTarget), which games with anti-cheat accept.
 */
import { Crosshair, Gamepad2, Hourglass, RotateCw, Settings2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { haptic } from '../../lib/haptics.ts'
import { lapclickerNative } from '../../lib/native.ts'
import type { HoldKeyName } from '../../lib/protocol.ts'
import type { InputTarget } from '../../lib/ws.ts'
import { timeWords, useMayPlay, usePlayClock, usePlayTime } from '../../store/playTime.ts'
import { usePremium } from '../../store/premium.ts'
import { useUi } from '../../store/ui.ts'
import { Button } from '../../ui/Button.tsx'
import { sheetOpened } from '../../ui/openSheets.ts'
import { StatusPill } from '../../ui/primitives.tsx'
import { GamerEditor } from './GamerEditor.tsx'
import { WatchAd } from './WatchAd.tsx'
import { bindingLabel, loadLayouts, saveLayouts, stickKeys, type Binding, type GameLayout, type SavedLayouts } from './layouts.ts'

/** While a key is held, it is asked for again this often (the laptop lets go after 2 s without). */
const REPEAT_MS = 500

/** Presses and lets go, counting holders: Shift held by two buttons stays down until both let go. */
function useGameInput(target: InputTarget) {
  const keys = useRef(new Map<HoldKeyName, number>())
  const buttons = useRef(new Map<string, number>())
  const remainder = useRef({ x: 0, y: 0 })
  // Counts the times everything was let go at once, so buttons that stay on switch off too.
  const [resets, setResets] = useState(0)

  const press = useCallback(
    (b: Binding) => {
      if (b.kind === 'key') {
        const n = keys.current.get(b.key) ?? 0
        keys.current.set(b.key, n + 1)
        if (n === 0) target.send('key.down', { key: b.key })
      } else {
        const n = buttons.current.get(b.button) ?? 0
        buttons.current.set(b.button, n + 1)
        if (n === 0) target.send('input.down', { button: b.button })
      }
    },
    [target],
  )

  const release = useCallback(
    (b: Binding) => {
      if (b.kind === 'key') {
        const n = keys.current.get(b.key) ?? 0
        if (n <= 1) {
          keys.current.delete(b.key)
          if (n === 1) target.send('key.up', { key: b.key })
        } else keys.current.set(b.key, n - 1)
      } else {
        const n = buttons.current.get(b.button) ?? 0
        if (n <= 1) {
          buttons.current.delete(b.button)
          if (n === 1) target.send('input.up', { button: b.button })
        } else buttons.current.set(b.button, n - 1)
      }
    },
    [target],
  )

  const look = useCallback(
    (dx: number, dy: number) => {
      // Whole steps only (a Bluetooth mouse moves in whole steps); the rest carries over.
      const x = remainder.current.x + dx
      const y = remainder.current.y + dy
      const sx = Math.trunc(x)
      const sy = Math.trunc(y)
      remainder.current = { x: x - sx, y: y - sy }
      if (sx !== 0 || sy !== 0) target.send('input.move', { dx: sx, dy: sy })
    },
    [target],
  )

  const releaseAll = useCallback(() => {
    for (const key of keys.current.keys()) target.send('key.up', { key })
    for (const button of buttons.current.keys()) target.send('input.up', { button: button as 'left' | 'right' | 'middle' })
    keys.current.clear()
    buttons.current.clear()
    setResets((n) => n + 1)
  }, [target])

  useEffect(() => {
    const timer = setInterval(() => {
      for (const key of keys.current.keys()) target.send('key.down', { key })
    }, REPEAT_MS)
    // Leaving the app, the screen or the phone's focus lets go of everything.
    const hidden = () => {
      if (document.visibilityState === 'hidden') releaseAll()
    }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('blur', releaseAll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('blur', releaseAll)
      releaseAll()
    }
  }, [target, releaseAll])

  return useMemo(() => ({ press, release, look, resets }), [press, release, look, resets])
}

type GameInput = ReturnType<typeof useGameInput>

export function GamerMode({ target, connected, onClose }: { target: InputTarget; connected: boolean; onClose: () => void }) {
  const [saved, setSaved] = useState<SavedLayouts>(loadLayouts)
  const [editing, setEditing] = useState(false)
  const layout = saved.layouts.find((l) => l.id === saved.current) ?? saved.layouts[0]
  const input = useGameInput(target)
  const upright = useUpright()
  const mayPlay = useMayPlay()
  usePlayClock(mayPlay && connected && !upright && !editing)

  useEffect(() => {
    void lapclickerNative().gameScreen({ on: true })
    // Ads are drawn over the page: none while this covers it.
    const closed = sheetOpened()
    return () => {
      closed()
      void lapclickerNative().gameScreen({ on: false })
    }
  }, [])

  const update = (next: SavedLayouts) => {
    setSaved(next)
    saveLayouts(next)
  }

  if (layout === undefined) return null
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gamer mode"
      data-no-swipe
      className="fixed inset-0 z-50 flex touch-none flex-col bg-[var(--color-bg)] select-none [-webkit-touch-callout:none]"
      onContextMenu={(e) => {
        e.preventDefault()
      }}
    >
      <header className="flex flex-wrap items-center gap-2 px-3 land:flex-nowrap pt-[max(0.25rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
        <button type="button" aria-label="Close gamer mode" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-strong)]" onClick={onClose}>
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <Gamepad2 className="ml-1 h-5 w-5 shrink-0 text-[var(--color-text-secondary)]" aria-hidden="true" />
        <label className="sr-only" htmlFor="gamer-layout">
          Game
        </label>
        <select
          id="gamer-layout"
          value={layout.id}
          className="min-h-11 min-w-0 truncate rounded-full bg-[var(--color-surface-strong)] px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          onChange={(e) => {
            update({ ...saved, current: e.target.value })
          }}
        >
          {saved.layouts.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        {!connected && <StatusPill tone="warn">Reconnecting...</StatusPill>}
        <TimeLeft />
        <button
          type="button"
          className="ml-auto flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--color-surface-strong)] px-4 text-sm font-medium"
          onClick={() => {
            setEditing(true)
          }}
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          <span className="trim-text">Buttons</span>
        </button>
      </header>

      {!mayPlay ? (
        // Taking the controls away lets go of every key and button they held.
        <TimeUp onClose={onClose} />
      ) : upright ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
          <RotateCw className="h-10 w-10 text-[var(--color-text-secondary)]" aria-hidden="true" />
          <p className="text-lg font-semibold">Turn your phone sideways to play</p>
          <p className="text-sm text-[var(--color-text-secondary)]">Left thumb moves, right thumb aims, scopes and shoots.</p>
        </div>
      ) : (
        <Controls layout={layout} input={input} />
      )}

      <GamerEditor
        open={editing}
        saved={saved}
        onChange={update}
        onClose={() => {
          setEditing(false)
        }}
      />
    </div>
  )
}

/** Without Premium: how much is left, louder in the last minutes. */
function TimeLeft() {
  const premium = usePremium((s) => s.premium)
  const words = usePlayTime((s) => (s.leftMs > 0 ? timeWords(s.leftMs) : null))
  const soon = usePlayTime((s) => s.leftMs <= 2 * 60_000)
  if (premium || words === null) return null
  return <StatusPill tone={soon ? 'warn' : 'off'}>{words} left</StatusPill>
}

function TimeUp({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 touch-pan-y flex-col items-center overflow-y-auto px-6 py-3 text-center">
      <div className="my-auto flex w-full max-w-sm flex-col gap-4 short:gap-3">
        <div className="flex flex-col items-center gap-2">
          <Hourglass className="h-9 w-9 text-[var(--color-text-secondary)] land:hidden" aria-hidden="true" />
          <h2 className="text-lg font-semibold">Your time is up</h2>
          <p className="text-sm text-[var(--color-text-secondary)]">Watch another ad to keep playing, or get Premium and play without a limit.</p>
        </div>
        <WatchAd again primary />
        <Button
          onClick={() => {
            onClose()
            useUi.getState().showGames()
          }}
        >
          See Premium
        </Button>
      </div>
    </div>
  )
}

function useUpright(): boolean {
  const query = useMemo(() => window.matchMedia('(orientation: portrait)'), [])
  const [upright, setUpright] = useState(query.matches)
  useEffect(() => {
    const change = () => {
      setUpright(query.matches)
    }
    query.addEventListener('change', change)
    return () => {
      query.removeEventListener('change', change)
    }
  }, [query])
  return upright
}

function Controls({ layout, input }: { layout: GameLayout; input: GameInput }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
      {layout.extras.length > 0 && (
        // Across the whole width, so even eight never reach down to Jump and Shoot.
        <div className="flex flex-wrap justify-end gap-x-2 gap-y-1 max-[639px]:gap-x-1 max-[639px]:[&>button]:min-w-12 max-[639px]:[&>button]:px-2">
          {layout.extras.map((e, i) => (
            <GameButton key={`${String(i)}-${e.label}`} label={e.label} bind={e.bind} input={input} size="small" />
          ))}
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <div className="flex w-[38%] items-end justify-center pb-2">
          <Stick layout={layout} input={input} />
        </div>
        <LookPad input={input} sensitivity={layout.sensitivity}>
          <div className="pointer-events-none absolute right-2 bottom-2 grid grid-cols-[auto_auto] items-end gap-3">
            <div className="flex flex-col items-end gap-3">
              <GameButton label="Scope" icon={<Crosshair className="h-6 w-6" aria-hidden="true" />} bind={layout.aim} input={input} size="medium" looks stays={layout.scopeStays} sensitivity={layout.sensitivity} />
              <GameButton label="Crouch" bind={layout.crouch} input={input} size="medium" />
            </div>
            <div className="flex flex-col items-center gap-3">
              <GameButton label="Jump" bind={layout.jump} input={input} size="medium" />
              <GameButton label="Shoot" bind={layout.shoot} input={input} size="large" looks sensitivity={layout.sensitivity} />
            </div>
          </div>
        </LookPad>
      </div>
    </div>
  )
}

/** Eight-way movement: the knob follows the thumb, and the keys change as it crosses a direction. */
function Stick({ layout, input }: { layout: GameLayout; input: GameInput }) {
  const pad = useRef<HTMLDivElement>(null)
  const pressed = useRef<HoldKeyName[]>([])
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  const set = (keys: HoldKeyName[]) => {
    for (const k of pressed.current) if (!keys.includes(k)) input.release({ kind: 'key', key: k })
    for (const k of keys) if (!pressed.current.includes(k)) input.press({ kind: 'key', key: k })
    pressed.current = keys
  }

  const follow = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = pad.current?.getBoundingClientRect()
    if (box === undefined) return
    const radius = box.width / 2
    let x = (e.clientX - (box.left + radius)) / radius
    let y = (e.clientY - (box.top + radius)) / radius
    const length = Math.hypot(x, y)
    if (length > 1) {
      x /= length
      y /= length
    }
    setKnob({ x, y })
    set(stickKeys(layout, x, y))
  }

  const end = () => {
    setKnob({ x: 0, y: 0 })
    set([])
  }

  // A layout change (arrows instead of WASD) lets go of the old keys.
  useEffect(() => () => {
    for (const k of pressed.current) input.release({ kind: 'key', key: k })
    pressed.current = []
  }, [layout, input])

  return (
    <div
      ref={pad}
      role="application"
      aria-label={`Movement stick: ${layout.movement === 'wasd' ? 'W A S D' : 'arrow keys'}`}
      data-testid="gamer-stick"
      className="relative aspect-square w-full max-w-[13rem] touch-none rounded-full bg-[var(--color-surface)] ring-1 ring-inset ring-[var(--color-line-strong)]"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        follow(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) follow(e)
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span
        aria-hidden="true"
        className="absolute top-1/2 left-1/2 h-[42%] w-[42%] rounded-full bg-[var(--color-text)] opacity-90 shadow-lg"
        style={{ transform: `translate(calc(-50% + ${String(knob.x * 58)}%), calc(-50% + ${String(knob.y * 58)}%))` }}
      />
    </div>
  )
}

/** The right side: drag anywhere that isn't a button to turn the view. */
function LookPad({ input, sensitivity, children }: { input: GameInput; sensitivity: number; children: ReactNode }) {
  const last = useRef<{ id: number; x: number; y: number } | null>(null)
  return (
    <div
      role="application"
      aria-label="Look: drag to aim"
      data-testid="gamer-look"
      className="relative flex-1 touch-none rounded-[var(--radius-card)] bg-[var(--color-surface)]/50"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        last.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      }}
      onPointerMove={(e) => {
        const l = last.current
        if (l?.id !== e.pointerId) return
        input.look((e.clientX - l.x) * sensitivity * 2, (e.clientY - l.y) * sensitivity * 2)
        last.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      }}
      onPointerUp={() => {
        last.current = null
      }}
      onPointerCancel={() => {
        last.current = null
      }}
    >
      {children}
    </div>
  )
}

const SIZES = {
  small: 'min-h-11 min-w-16 rounded-full px-3 text-xs',
  medium: 'h-16 w-16 rounded-full text-xs',
  large: 'h-24 w-24 rounded-full text-sm',
} as const

interface GameButtonProps {
  label: string
  icon?: ReactNode
  bind: Binding
  input: GameInput
  size: keyof typeof SIZES
  /** Sliding the finger also turns the view (Shoot and Scope). */
  looks?: boolean
  /** One tap presses and stays, the next lets go. */
  stays?: boolean
  sensitivity?: number
}

/** Held while the finger is down, or from one tap to the next when it `stays`. */
function GameButton({ label, icon, bind, input, size, looks = false, stays = false, sensitivity = 1 }: GameButtonProps) {
  const { press, release, look, resets } = input
  const [down, setDown] = useState(false)
  /** What this button is holding: the binding it pressed, even if the layout changes meanwhile. */
  const holding = useRef<Binding | null>(null)
  const finger = useRef<{ x: number; y: number } | null>(null)

  const letGo = useCallback(() => {
    if (holding.current !== null) release(holding.current)
    holding.current = null
    setDown(false)
  }, [release])

  // Another key, another way of working, everything let go at once, or leaving: off.
  useEffect(() => letGo, [bind, stays, resets, letGo])

  const end = () => {
    if (finger.current === null) return
    finger.current = null
    if (!stays) letGo()
  }
  return (
    <button
      type="button"
      aria-label={`${label} (${bindingLabel(bind)})`}
      aria-pressed={down}
      className={`pointer-events-auto flex touch-none flex-col items-center justify-center gap-1.5 font-semibold ring-1 ring-inset transition-transform duration-75 ${SIZES[size]} ${
        down ? 'scale-95 bg-[var(--color-text)] text-[var(--color-bg)] ring-transparent' : 'bg-[var(--color-surface-strong)] ring-[var(--color-line-strong)]'
      }`}
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        finger.current = { x: e.clientX, y: e.clientY }
        haptic('tick')
        if (stays && holding.current !== null) {
          letGo()
          return
        }
        holding.current = bind
        setDown(true)
        press(bind)
      }}
      onPointerMove={(e) => {
        const f = finger.current
        if (f === null || !looks) return
        look((e.clientX - f.x) * sensitivity * 2, (e.clientY - f.y) * sensitivity * 2)
        finger.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      {icon}
      <span className="trim-text">{label}</span>
    </button>
  )
}
