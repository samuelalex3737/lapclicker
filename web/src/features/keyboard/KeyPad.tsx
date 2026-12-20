/**
 * Live typing, quick keys, shortcuts and key combos. Sends the same messages whether they go to
 * the laptop program (Keys tab) or over Bluetooth (features/bluetooth).
 */
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CornerDownLeft, Delete, Space, type LucideIcon } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { haptic } from '../../lib/haptics.ts'
import { COMBO_KEYS, commonShortcuts, liveDiff, modifierLabel, type HostOs } from '../../lib/keys.ts'
import type { KeyName, Modifier } from '../../lib/protocol.ts'
import type { InputTarget } from '../../lib/ws.ts'
import { Card } from '../../ui/primitives.tsx'

function press(target: InputTarget, key: KeyName, modifiers: Modifier[] = []) {
  haptic('click')
  target.send('key.press', { key, modifiers })
}

const START: Record<HostOs, { label: string; key: KeyName; modifiers: Modifier[] }> = {
  windows: { label: 'Start', key: 'esc', modifiers: ['ctrl'] },
  macos: { label: 'Spotlight', key: 'space', modifiers: ['meta'] },
  linux: { label: 'Activities', key: 's', modifiers: ['meta'] },
}

const ARROWS: { key: KeyName; label: string; Icon: LucideIcon }[] = [
  { key: 'left', label: 'Left', Icon: ArrowLeft },
  { key: 'up', label: 'Up', Icon: ArrowUp },
  { key: 'down', label: 'Down', Icon: ArrowDown },
  { key: 'right', label: 'Right', Icon: ArrowRight },
]

// The keys come in three groups: stacked in portrait, side by side when the phone is sideways.
const GROUP = 'flex min-w-0 flex-col gap-2.5 short:gap-2 land:flex-1'

const keyClass =
  'flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--color-surface-strong)] px-3 text-sm font-medium ring-1 ring-inset ring-[var(--color-line)] outline-none active:bg-[var(--color-line-strong)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]'

function KeyButton(props: { target: InputTarget; k: KeyName; label: string; Icon?: LucideIcon | undefined; modifiers?: Modifier[]; className?: string }) {
  const Icon = props.Icon
  return (
    <button
      type="button"
      aria-label={props.label}
      className={`${keyClass} ${props.className ?? ''}`}
      onClick={() => {
        press(props.target, props.k, props.modifiers ?? [])
      }}
    >
      {Icon !== undefined ? <Icon className="h-5 w-5" aria-hidden="true" /> : props.label}
    </button>
  )
}

/** Every keystroke goes straight to the laptop. */
function LiveBox({ target }: { target: InputTarget }) {
  const [text, setText] = useState('')
  const previous = useRef('')
  return (
    <label className="flex flex-col">
      <span className="sr-only">Type on the laptop</span>
      <input
        value={text}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Type here - it appears on the laptop"
        onChange={(e) => {
          const next = e.target.value
          for (const edit of liveDiff(previous.current, next)) {
            if (edit.kind === 'text') target.send('key.text', { text: edit.text })
            else for (let i = 0; i < edit.count; i += 1) target.send('key.press', { key: 'backspace', modifiers: [] })
          }
          previous.current = next
          setText(next)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            press(target, 'enter')
            previous.current = ''
            setText('')
          } else if (e.key === 'Backspace' && text.length === 0) {
            press(target, 'backspace')
          }
        }}
        className="min-h-12 rounded-[var(--radius-control)] bg-[var(--color-surface)] px-4 text-base ring-1 ring-inset ring-[var(--color-line)] outline-none placeholder:text-[var(--color-text-tertiary)] focus:ring-2 focus:ring-[var(--color-accent)]"
      />
    </label>
  )
}

function ComboBuilder({ target, os }: { target: InputTarget; os: HostOs }) {
  const [mods, setMods] = useState<Modifier[]>([])
  const toggle = (m: Modifier) => {
    haptic('tick')
    setMods((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]))
  }
  return (
    <Card className="flex flex-col gap-2 p-3 short:p-2.5 land:p-2.5">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)] short:sr-only land:sr-only">
        Key combo <span className="font-normal normal-case">- pick modifiers, then a key</span>
      </h2>
      <div className="flex gap-2" role="group" aria-label="Modifiers">
        {(['ctrl', 'alt', 'shift', 'meta'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mods.includes(m)}
            className={`${keyClass} flex-1 ${mods.includes(m) ? 'bg-[var(--color-text)] text-[var(--color-bg)]' : ''}`}
            onClick={() => {
              toggle(m)
            }}
          >
            {modifierLabel(m, os)}
          </button>
        ))}
      </div>
      <div className="-mx-3 flex gap-2 overflow-x-auto px-3" data-no-swipe aria-label="Then press">
        {COMBO_KEYS.map((k) => (
          <button
            key={k}
            type="button"
            className={`${keyClass} shrink-0 uppercase`}
            onClick={() => {
              press(target, k, mods)
              setMods([])
            }}
          >
            {k}
          </button>
        ))}
      </div>
    </Card>
  )
}

/** `children` go above the typing box, in the first column when the phone is sideways. */
export function KeyPad({ target, os, children }: { target: InputTarget; os: HostOs; children?: ReactNode }) {
  const start = START[os]
  return (
    <div className="flex flex-col gap-2.5 short:gap-2 land:flex-row land:items-start land:gap-4">
      <div className={GROUP}>
        {children}
        <LiveBox target={target} />
      </div>
      <div className={GROUP}>
        <div className="grid grid-cols-4 gap-2">
          <KeyButton target={target} k="esc" label="Esc" />
          <KeyButton target={target} k="tab" label="Tab" />
          <KeyButton target={target} k="backspace" label="Backspace" Icon={Delete} />
          <KeyButton target={target} k="enter" label="Enter" Icon={CornerDownLeft} />
          <KeyButton target={target} k="space" label="Space" Icon={Space} className="col-span-2" />
          <KeyButton target={target} k="f" label="F" />
          <KeyButton target={target} k={start.key} label={start.label} modifiers={start.modifiers} />
        </div>
        <div className="grid grid-cols-4 gap-2">
          {ARROWS.map((a) => (
            <KeyButton key={a.key} target={target} k={a.key} label={a.label} Icon={a.Icon} />
          ))}
        </div>
      </div>
      <div className={GROUP}>
        {/* Two rows of shortcuts, or one scrolling row when the screen is short. */}
        <div className="grid grid-cols-3 gap-2 short:-mx-4 short:flex short:overflow-x-auto short:px-4" data-no-swipe>
          {commonShortcuts(os).map((c) => (
            <KeyButton key={c.label} target={target} k={c.key} label={c.label} modifiers={c.modifiers} className="short:shrink-0" />
          ))}
        </div>
        <ComboBuilder target={target} os={os} />
      </div>
    </div>
  )
}
