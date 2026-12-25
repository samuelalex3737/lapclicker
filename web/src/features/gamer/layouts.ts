/**
 * Gamer mode's button layouts: which key or mouse button each on-screen control presses.
 * Presets for two kinds of shooter, plus the person's own, kept on this phone. They are named after
 * the kind of game, not after a game: those names belong to their makers.
 */
import { HOLD_KEY_NAMES, type HoldKeyName } from '../../lib/protocol.ts'

export type MouseButton = 'left' | 'right' | 'middle'
export type Binding = { kind: 'key'; key: HoldKeyName } | { kind: 'mouse'; button: MouseButton }

export interface ExtraButton {
  label: string
  bind: Binding
}

export interface GameLayout {
  id: string
  name: string
  /** The stick presses W A S D or the arrow keys. */
  movement: 'wasd' | 'arrows'
  shoot: Binding
  /** The scope: looking down the gun's sights. */
  aim: Binding
  /** One tap scopes in and stays, the next scopes out. False: only while the finger is down. */
  scopeStays: boolean
  jump: Binding
  crouch: Binding
  /** The person chooses how many, up to MAX_EXTRAS. */
  extras: ExtraButton[]
  /** How far the view turns for a finger's movement. */
  sensitivity: number
}

export const MAX_EXTRAS = 8
export const MAX_LABEL = 10
export const SENSITIVITY = { min: 0.3, max: 4, step: 0.1 } as const

const key = (k: HoldKeyName): Binding => ({ kind: 'key', key: k })
const mouse = (button: MouseButton): Binding => ({ kind: 'mouse', button })
const extra = (label: string, k: HoldKeyName): ExtraButton => ({ label, bind: key(k) })

/** The usual default keys, so a layout works without changing the game's settings. */
export const PRESETS: readonly GameLayout[] = [
  {
    id: 'tactical',
    name: 'Tactical shooter',
    movement: 'wasd',
    shoot: mouse('left'),
    aim: mouse('right'),
    scopeStays: true,
    jump: key('space'),
    crouch: key('ctrl'),
    extras: [
      extra('Reload', 'r'),
      extra('Ability C', 'c'),
      extra('Ability Q', 'q'),
      extra('Ability E', 'e'),
      extra('Ultimate', 'x'),
      extra('Walk', 'shift'),
      extra('Use', 'f'),
      extra('Plant', '4'),
    ],
    sensitivity: 1.2,
  },
  {
    id: 'fast',
    name: 'Fast shooter',
    movement: 'wasd',
    shoot: mouse('left'),
    aim: mouse('right'),
    scopeStays: true,
    jump: key('space'),
    crouch: key('shift'),
    extras: [extra('Reload', 'r'), extra('Secondary', 'e'), extra('Melee', 'q')],
    sensitivity: 1.4,
  },
  {
    id: 'custom',
    name: 'Custom',
    movement: 'wasd',
    shoot: mouse('left'),
    aim: mouse('right'),
    scopeStays: true,
    jump: key('space'),
    crouch: key('ctrl'),
    extras: [extra('Reload', 'r'), extra('Use', 'e')],
    sensitivity: 1.2,
  },
]

const KEY_LABELS: Partial<Record<HoldKeyName, string>> = {
  space: 'Space',
  shift: 'Shift',
  ctrl: 'Ctrl',
  alt: 'Alt',
  enter: 'Enter',
  esc: 'Esc',
  tab: 'Tab',
  backspace: 'Backspace',
  capslock: 'Caps Lock',
  up: 'Up arrow',
  down: 'Down arrow',
  left: 'Left arrow',
  right: 'Right arrow',
}

export function bindingLabel(b: Binding): string {
  if (b.kind === 'mouse') return { left: 'Left click', right: 'Right click', middle: 'Middle click' }[b.button]
  const named = KEY_LABELS[b.key]
  if (named !== undefined) return named
  return b.key.toUpperCase()
}

/** Every choice a button can be bound to, as `key:<name>` or `mouse:<button>`. */
export const BINDING_CHOICES: readonly { value: string; label: string }[] = [
  ...(['left', 'right', 'middle'] as const).map((b) => ({ value: `mouse:${b}`, label: bindingLabel(mouse(b)) })),
  ...HOLD_KEY_NAMES.map((k) => ({ value: `key:${k}`, label: bindingLabel(key(k)) })),
]

export function bindingValue(b: Binding): string {
  return b.kind === 'mouse' ? `mouse:${b.button}` : `key:${b.key}`
}

export function parseBinding(value: unknown): Binding | null {
  if (typeof value !== 'string') return null
  const [kind, name] = value.split(':', 2)
  if (kind === 'mouse' && (name === 'left' || name === 'right' || name === 'middle')) return mouse(name)
  if (kind === 'key' && name !== undefined && (HOLD_KEY_NAMES as readonly string[]).includes(name)) return key(name)
  return null
}

/** The keys the stick presses, in the order up, left, down, right. */
export function movementKeys(layout: GameLayout): readonly [HoldKeyName, HoldKeyName, HoldKeyName, HoldKeyName] {
  return layout.movement === 'arrows' ? ['up', 'left', 'down', 'right'] : ['w', 'a', 's', 'd']
}

/**
 * The movement keys for a stick at (x, y), each from -1 to 1 with y down: eight directions, and
 * nothing inside the dead zone in the middle.
 */
export function stickKeys(layout: GameLayout, x: number, y: number, deadZone = 0.28): HoldKeyName[] {
  if (Math.hypot(x, y) < deadZone) return []
  const [up, left, down, right] = movementKeys(layout)
  // 22.5 degrees either side of a diagonal counts as that diagonal.
  const angle = Math.atan2(-y, x)
  const sector = Math.round(angle / (Math.PI / 4))
  const pressed: Record<number, HoldKeyName[]> = {
    0: [right],
    1: [up, right],
    2: [up],
    3: [up, left],
    4: [left],
    [-4]: [left],
    [-3]: [down, left],
    [-2]: [down],
    [-1]: [down, right],
  }
  return pressed[sector] ?? []
}

// ---------------------------------------------------------------- saved on this phone

const STORE_KEY = 'lapclicker.gamer.v1'

/** What two presets were called up to version 1.5.4, so buttons someone changed then are kept. */
const OLD_IDS: Partial<Record<string, string>> = { valorant: 'tactical', krunker: 'fast' }
const newId = (id: string) => OLD_IDS[id] ?? id

export interface SavedLayouts {
  layouts: GameLayout[]
  current: string
}

function clean(raw: unknown): GameLayout | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const binding = (v: unknown) => (typeof v === 'object' && v !== null ? parseBinding(bindingValue(v as Binding)) : null)
  const shoot = binding(r.shoot)
  const aim = binding(r.aim)
  const jump = binding(r.jump)
  const crouch = binding(r.crouch)
  if (typeof r.id !== 'string' || typeof r.name !== 'string' || shoot === null || aim === null || jump === null || crouch === null) return null
  const extras = (Array.isArray(r.extras) ? r.extras : [])
    .slice(0, MAX_EXTRAS)
    .map((e: unknown) => {
      if (typeof e !== 'object' || e === null) return null
      const x = e as Record<string, unknown>
      const bind = binding(x.bind)
      return typeof x.label === 'string' && bind !== null ? { label: x.label.slice(0, MAX_LABEL), bind } : null
    })
    .filter((e): e is ExtraButton => e !== null)
  const sensitivity = typeof r.sensitivity === 'number' && Number.isFinite(r.sensitivity) ? r.sensitivity : 1.2
  return {
    id: newId(r.id.slice(0, 40)),
    name: r.name.slice(0, 24),
    movement: r.movement === 'arrows' ? 'arrows' : 'wasd',
    shoot,
    aim,
    scopeStays: r.scopeStays !== false,
    jump,
    crouch,
    extras,
    sensitivity: Math.min(SENSITIVITY.max, Math.max(SENSITIVITY.min, sensitivity)),
  }
}

/** The presets, with any the person changed in their place. */
export function loadLayouts(): SavedLayouts {
  const fallback = { layouts: PRESETS.map((p) => structuredClone(p)), current: 'tactical' }
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as { layouts?: unknown; current?: unknown } | null
    if (raw === null || !Array.isArray(raw.layouts)) return fallback
    const saved = raw.layouts.map(clean).filter((l): l is GameLayout => l !== null)
    // The name is always the preset's: it can't be changed in the app, and an old copy has the old one.
    const layouts = PRESETS.map((p) => ({ ...(saved.find((s) => s.id === p.id) ?? structuredClone(p)), name: p.name }))
    const wanted = typeof raw.current === 'string' ? newId(raw.current) : ''
    const current = layouts.some((l) => l.id === wanted) ? wanted : 'tactical'
    return { layouts, current }
  } catch {
    return fallback
  }
}

export function saveLayouts(saved: SavedLayouts): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(saved))
  } catch {
    // Private mode or full storage: the layout still works until the app closes.
  }
}

export function presetFor(id: string): GameLayout | undefined {
  return PRESETS.find((p) => p.id === id)
}
