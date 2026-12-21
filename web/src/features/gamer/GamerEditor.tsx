/** Gamer mode's button settings: what each button presses, how many extras, how fast the view turns. */
import { Minus, Plus, RotateCcw } from 'lucide-react'
import { useId } from 'react'
import { Button, IconButton } from '../../ui/Button.tsx'
import { Sheet } from '../../ui/Sheet.tsx'
import { SegmentedControl } from '../../ui/primitives.tsx'
import {
  BINDING_CHOICES,
  bindingValue,
  MAX_EXTRAS,
  MAX_LABEL,
  parseBinding,
  presetFor,
  SENSITIVITY,
  type Binding,
  type GameLayout,
  type SavedLayouts,
} from './layouts.ts'

const CORE: { field: 'shoot' | 'aim' | 'jump' | 'crouch'; label: string }[] = [
  { field: 'shoot', label: 'Shoot' },
  { field: 'aim', label: 'Scope' },
  { field: 'jump', label: 'Jump' },
  { field: 'crouch', label: 'Crouch' },
]

export function GamerEditor(props: { open: boolean; saved: SavedLayouts; onChange: (saved: SavedLayouts) => void; onClose: () => void }) {
  const layout = props.saved.layouts.find((l) => l.id === props.saved.current)
  const change = (patch: Partial<GameLayout>) => {
    if (layout === undefined) return
    props.onChange({ ...props.saved, layouts: props.saved.layouts.map((l) => (l.id === layout.id ? { ...l, ...patch } : l)) })
  }
  return (
    <Sheet open={props.open} title={layout === undefined ? 'Buttons' : `${layout.name} buttons`} onClose={props.onClose}>
      {layout !== undefined && (
        <div className="flex flex-col gap-4">
          <SegmentedControl
            label="Movement"
            options={[
              { value: 'wasd', label: 'W A S D' },
              { value: 'arrows', label: 'Arrow keys' },
            ]}
            value={layout.movement}
            onChange={(movement) => {
              change({ movement })
            }}
          />
          <div className="grid grid-cols-2 gap-3">
            {CORE.map(({ field, label }) => (
              <BindingPicker
                key={field}
                label={label}
                value={layout[field]}
                onChange={(bind) => {
                  change({ [field]: bind })
                }}
              />
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium">Scope button</p>
            <SegmentedControl
              label="Scope button"
              options={[
                { value: 'tap', label: 'Tap on / off' },
                { value: 'hold', label: 'Hold' },
              ]}
              value={layout.scopeStays ? 'tap' : 'hold'}
              onChange={(way) => {
                change({ scopeStays: way === 'tap' })
              }}
            />
            <p className="text-sm text-[var(--color-text-secondary)]">If the game&apos;s own scope setting is Toggle, choose Hold.</p>
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            <span className="flex justify-between">
              <span>Aim speed</span>
              <span className="tabular-nums text-[var(--color-text-secondary)]">{layout.sensitivity.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={SENSITIVITY.min}
              max={SENSITIVITY.max}
              step={SENSITIVITY.step}
              value={layout.sensitivity}
              className="h-11 accent-[var(--color-accent)]"
              onChange={(e) => {
                change({ sensitivity: Number(e.target.value) })
              }}
            />
          </label>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Extra buttons</p>
              <p className="text-sm text-[var(--color-text-secondary)]">Reload, abilities, weapons: up to {MAX_EXTRAS}.</p>
            </div>
            <div className="flex items-center gap-2">
              <IconButton
                label="One button fewer"
                disabled={layout.extras.length === 0}
                onClick={() => {
                  change({ extras: layout.extras.slice(0, -1) })
                }}
              >
                <Minus className="h-5 w-5" />
              </IconButton>
              <span className="w-6 text-center text-lg font-semibold tabular-nums" aria-live="polite" aria-label={`${String(layout.extras.length)} extra buttons`}>
                {layout.extras.length}
              </span>
              <IconButton
                label="One more button"
                disabled={layout.extras.length >= MAX_EXTRAS}
                onClick={() => {
                  change({ extras: [...layout.extras, { label: `Key ${String(layout.extras.length + 1)}`, bind: { kind: 'key', key: '1' } }] })
                }}
              >
                <Plus className="h-5 w-5" />
              </IconButton>
            </div>
          </div>
          {layout.extras.map((extra, i) => (
            <div key={String(i)} className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Name
                <input
                  value={extra.label}
                  maxLength={MAX_LABEL}
                  className="min-h-11 rounded-[var(--radius-control)] bg-[var(--color-bg-raised)] px-3 ring-1 ring-inset ring-[var(--color-line)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                  onChange={(e) => {
                    change({ extras: layout.extras.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })
                  }}
                />
              </label>
              <BindingPicker
                label="Presses"
                value={extra.bind}
                onChange={(bind) => {
                  change({ extras: layout.extras.map((x, j) => (j === i ? { ...x, bind } : x)) })
                }}
              />
            </div>
          ))}

          <Button
            icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
            onClick={() => {
              const preset = presetFor(layout.id)
              if (preset !== undefined) change(structuredClone(preset))
            }}
          >
            Back to {layout.name}&apos;s defaults
          </Button>
        </div>
      )}
    </Sheet>
  )
}

function BindingPicker(props: { label: string; value: Binding; onChange: (bind: Binding) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5 text-sm font-medium">
      <label htmlFor={id}>{props.label}</label>
      <select
        id={id}
        value={bindingValue(props.value)}
        className="min-h-11 rounded-[var(--radius-control)] bg-[var(--color-bg-raised)] px-3 ring-1 ring-inset ring-[var(--color-line)] outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
        onChange={(e) => {
          const bind = parseBinding(e.target.value)
          if (bind !== null) props.onChange(bind)
        }}
      >
        {BINDING_CHOICES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    </div>
  )
}
