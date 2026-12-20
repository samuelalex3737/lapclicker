/** Android app: Wi-Fi or Bluetooth, one tap away at the top of every screen in both modes. */
import { Bluetooth, Wifi, type LucideIcon } from 'lucide-react'
import { haptic } from '../lib/haptics.ts'

export type ConnectionMode = 'wifi' | 'bluetooth'

const MODES: { id: ConnectionMode; label: string; Icon: LucideIcon }[] = [
  { id: 'wifi', label: 'Wi-Fi', Icon: Wifi },
  { id: 'bluetooth', label: 'Bluetooth', Icon: Bluetooth },
]

export function ModeSwitch({ mode, onPick }: { mode: ConnectionMode; onPick: (mode: ConnectionMode) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Connection"
      className="flex shrink-0 rounded-full bg-[var(--color-surface)] ring-1 ring-inset ring-[var(--color-line)]"
    >
      {MODES.map(({ id, label, Icon }) => {
        const active = id === mode
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            className="flex h-11 w-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            onClick={() => {
              if (active) return
              haptic('tick')
              onPick(id)
            }}
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full ${active ? 'bg-[var(--color-text)] text-[var(--color-bg)]' : 'text-[var(--color-text-secondary)]'}`}
            >
              <Icon className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
            </span>
          </button>
        )
      })}
    </div>
  )
}
