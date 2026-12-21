import { beforeEach, describe, expect, it } from 'vitest'

// The unit tests run outside a browser: a small in-memory stand-in for the phone's storage.
const memory = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memory.set(k, v)
  },
  removeItem: (k: string) => {
    memory.delete(k)
  },
  clear: () => {
    memory.clear()
  },
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size
  },
}
import { periodWords } from '../../src/lib/billing.ts'
import { loadLayouts, PRESETS, saveLayouts, stickKeys } from '../../src/features/gamer/layouts.ts'

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('missing')
  return value
}

const wasd = must(PRESETS[0])
const arrows = { ...wasd, movement: 'arrows' as const }

describe('the movement stick', () => {
  it('presses nothing near the middle', () => {
    expect(stickKeys(wasd, 0, 0)).toEqual([])
    expect(stickKeys(wasd, 0.2, -0.1)).toEqual([])
  })

  it('has eight directions', () => {
    expect(stickKeys(wasd, 0, -1)).toEqual(['w'])
    expect(stickKeys(wasd, 0.7, -0.7)).toEqual(['w', 'd'])
    expect(stickKeys(wasd, 1, 0)).toEqual(['d'])
    expect(stickKeys(wasd, 0.7, 0.7)).toEqual(['s', 'd'])
    expect(stickKeys(wasd, 0, 1)).toEqual(['s'])
    expect(stickKeys(wasd, -0.7, 0.7)).toEqual(['s', 'a'])
    expect(stickKeys(wasd, -1, 0)).toEqual(['a'])
    expect(stickKeys(wasd, -0.7, -0.7)).toEqual(['w', 'a'])
  })

  it('a slightly off-straight push stays straight', () => {
    expect(stickKeys(wasd, 0.3, -0.95)).toEqual(['w'])
  })

  it('uses the arrow keys when chosen', () => {
    expect(stickKeys(arrows, 0.7, -0.7)).toEqual(['up', 'right'])
  })
})

describe('saved layouts', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('starts with the presets', () => {
    const saved = loadLayouts()
    expect(saved.current).toBe('valorant')
    expect(saved.layouts.map((l) => l.id)).toEqual(['valorant', 'krunker', 'custom'])
    expect(saved.layouts[0]?.extras).toHaveLength(8)
  })

  it('keeps changes, and drops anything that is not a real key', () => {
    const saved = loadLayouts()
    const krunker = must(saved.layouts[1])
    krunker.extras.push({ label: 'Spray', bind: { kind: 'key', key: 't' } })
    saveLayouts({ ...saved, current: 'krunker' })
    const raw = JSON.parse(must(localStorage.getItem('lapclicker.gamer.v1'))) as { layouts: { extras: unknown[] }[] }
    must(raw.layouts[1]).extras.push({ label: 'Bad', bind: { kind: 'key', key: 'meta' } }, { label: 'X'.repeat(40), bind: { kind: 'mouse', button: 'left' } })
    localStorage.setItem('lapclicker.gamer.v1', JSON.stringify(raw))

    const again = loadLayouts()
    expect(again.current).toBe('krunker')
    const extras = must(again.layouts[1]).extras
    expect(extras.map((e) => e.label)).toEqual(['Reload', 'Secondary', 'Melee', 'Spray', 'XXXXXXXXXX'])
  })

  it('falls back to the presets when the saved copy is broken', () => {
    localStorage.setItem('lapclicker.gamer.v1', '{not json')
    expect(loadLayouts().layouts).toHaveLength(3)
    localStorage.setItem('lapclicker.gamer.v1', JSON.stringify({ layouts: [{ id: 'valorant', name: 1 }], current: 'nope' }))
    const saved = loadLayouts()
    expect(saved.current).toBe('valorant')
    expect(saved.layouts[0]?.name).toBe('Valorant')
  })
})

describe('trial periods in words', () => {
  it('reads Google Play periods', () => {
    expect(periodWords('P1W')).toBe('7 days')
    expect(periodWords('P3D')).toBe('3 days')
    expect(periodWords('P1M')).toBe('1 month')
    expect(periodWords(undefined)).toBeNull()
    expect(periodWords('nonsense')).toBeNull()
  })
})
