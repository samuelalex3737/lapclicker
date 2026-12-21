import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  charStroke,
  HidTarget,
  keyReports,
  keyUsage,
  mouseReport,
  REPORT_DESCRIPTOR,
  REPORT_SIZES,
  releaseReports,
  textReports,
  type HidBatch,
} from '../../src/lib/hid.ts'
import { COMBO_KEYS } from '../../src/lib/keys.ts'
import { KEY_NAMES } from '../../src/lib/protocol.ts'

/** Reads the descriptor the way a computer does: input bits per report id. */
function inputBits(descriptor: readonly number[]): { bits: Map<number, number>; depth: number } {
  const bits = new Map<number, number>()
  let size = 0
  let count = 0
  let id = 0
  let depth = 0
  for (let i = 0; i < descriptor.length; ) {
    const prefix = descriptor[i] ?? 0
    const length = [0, 1, 2, 4][prefix & 3] ?? 0
    let value = 0
    for (let b = 0; b < length; b += 1) value |= (descriptor[i + 1 + b] ?? 0) << (8 * b)
    const tag = prefix & 0xfc
    if (tag === 0x74) size = value
    else if (tag === 0x94) count = value
    else if (tag === 0x84) id = value
    else if (tag === 0x80) bits.set(id, (bits.get(id) ?? 0) + size * count)
    else if (tag === 0xa0) depth += 1
    else if (tag === 0xc0) depth -= 1
    i += 1 + length
  }
  return { bits, depth }
}

function target(os: 'windows' | 'macos' = 'windows') {
  const batches: HidBatch[] = []
  const skipped: string[][] = []
  const hid = new HidTarget((b) => batches.push(b), () => os, (c) => skipped.push(c))
  return { hid, batches, skipped, data: () => batches.flatMap((b) => b.reports.map((r) => `${String(r.id)}:${r.data}`)) }
}

describe('what the laptop is told at pairing', () => {
  it('describes reports of exactly the sizes that are sent', () => {
    const { bits, depth } = inputBits(REPORT_DESCRIPTOR)
    expect(depth).toBe(0)
    for (const [id, bytes] of Object.entries(REPORT_SIZES)) expect(bits.get(Number(id)), `report ${id}`).toBe(bytes * 8)
    expect(bits.size).toBe(3)
    const all = [...keyReports('a', []), ...keyReports('volume_up', []), mouseReport(1, 5, -5, 1, -1), ...releaseReports()]
    for (const r of all) expect(r.data.length / 2, `report ${String(r.id)}`).toBe(REPORT_SIZES[r.id])
  })

  it('agrees with the native side about report sizes', () => {
    const java = readFileSync(
      new URL('../../android/app/src/main/java/io/github/samuelalex3737/lapclicker/BluetoothHid.java', import.meta.url),
      'utf8',
    )
    const sizes: Record<string, number> = Object.fromEntries([...java.matchAll(/case (\d+):\s+return (\d+);/g)].map((m): [string, number] => [m[1] ?? '', Number(m[2])]))
    expect(sizes).toEqual(REPORT_SIZES)
  })
})

describe('keys', () => {
  it('every key the app can send exists, with no two alike', () => {
    const usages = KEY_NAMES.map((k) => keyReports(k, [])[0]).map((r) => `${String(r?.id)}:${r?.data ?? 'missing'}`)
    expect(usages.filter((u) => u.includes('missing'))).toEqual([])
    expect(new Set(usages).size).toBe(KEY_NAMES.length)
    for (const k of COMBO_KEYS) expect(keyUsage(k), k).not.toBeNull()
  })

  it('uses the standard usage numbers', () => {
    expect([keyUsage('a'), keyUsage('z'), keyUsage('1'), keyUsage('0'), keyUsage('f1'), keyUsage('f12')]).toEqual([
      0x04, 0x1d, 0x1e, 0x27, 0x3a, 0x45,
    ])
  })

  it('presses with modifiers, then lets everything go', () => {
    const { hid, batches, data } = target()
    hid.send('key.press', { key: 'tab', modifiers: ['ctrl', 'shift'] })
    expect(data()).toEqual(['1:03002b0000000000', '1:0000000000000000'])
    expect(batches[0]?.important).toBe(true)
  })

  it('media keys go out as media keys', () => {
    const { hid, data } = target()
    hid.send('key.press', { key: 'media_play_pause', modifiers: [] })
    hid.send('key.press', { key: 'volume_up', modifiers: [] })
    expect(data()).toEqual(['3:cd00', '3:0000', '3:e900', '3:0000'])
  })
})

describe('typing', () => {
  it('types capitals, symbols, spaces and new lines', () => {
    const { reports, skipped } = textReports('Hi!\n')
    expect(skipped).toEqual([])
    expect(reports.map((r) => r.data)).toEqual([
      '02000b0000000000', '0000000000000000', '00000c0000000000', '0000000000000000',
      '02001e0000000000', '0000000000000000', '0000280000000000', '0000000000000000',
    ])
  })

  it('covers every printable ASCII character, each with its own stroke', () => {
    const strokes = new Set<string>()
    for (let code = 32; code < 127; code += 1) {
      const stroke = charStroke(String.fromCharCode(code))
      expect(stroke, String.fromCharCode(code)).not.toBeNull()
      strokes.add(JSON.stringify(stroke))
    }
    expect(strokes.size).toBe(95)
  })

  it("straightens phone quotes and says what it can't type", () => {
    const { hid, batches, skipped } = target()
    hid.send('key.text', { text: 'don\u2019t \u20b9\u{1f600}' })
    expect(batches[0]?.reports).toHaveLength(12)
    expect(skipped).toEqual([['\u20b9', '\u{1f600}']])
  })
})

describe('mouse', () => {
  it('moves in both directions, and only motion may be dropped', () => {
    const { hid, batches, data } = target()
    hid.send('input.move', { dx: 300, dy: -2 })
    expect(data()).toEqual(['2:002c01feff0000'])
    expect(batches[0]?.important).toBe(false)
  })

  it('keeps a button held while dragging', () => {
    const { hid, data } = target()
    hid.send('input.down', { button: 'left' })
    hid.send('input.move', { dx: 1, dy: 1 })
    hid.send('input.up', { button: 'left' })
    expect(data()).toEqual(['2:01000000000000', '2:01010001000000', '2:00000000000000'])
  })

  it('adds part-notches up to whole ones, and scrolls down for content further down', () => {
    const { hid, data } = target()
    for (let i = 0; i < 10; i += 1) hid.send('input.scroll', { dx: 0, dy: 0.1 })
    expect(data()).toEqual(['2:0000000000ff00'])
    hid.send('input.scroll', { dx: 2, dy: -1 })
    expect(data().at(-1)).toBe('2:00000000000102')
  })

  it('zooms with the key the laptop uses', () => {
    const win = target()
    win.hid.send('input.zoom', { dir: 'in' })
    const mac = target('macos')
    mac.hid.send('input.zoom', { dir: 'out' })
    expect([win.data()[0], mac.data()[0]]).toEqual(['1:01002e0000000000', '1:08002d0000000000'])
  })

  it('lets go of everything on release, and ignores what needs the laptop program', () => {
    const { hid, data } = target()
    hid.send('input.down', { button: 'right' })
    hid.release()
    hid.send('input.move', { dx: 1, dy: 0 })
    expect(data().slice(1)).toEqual(['1:0000000000000000', '2:00000000000000', '3:0000', '2:00010000000000'])
    expect(hid.send('volume.set', { level: 20 })).toBeNull()
  })
})

describe('keys held for a game', () => {
  it('holds several keys and Shift at once, and sends only changes', () => {
    const { hid, data } = target()
    hid.send('key.down', { key: 'w' })
    hid.send('key.down', { key: 'shift' })
    hid.send('key.down', { key: 'd' })
    hid.send('key.down', { key: 'w' }) // repeated while held: nothing new to send
    hid.send('key.up', { key: 'w' })
    hid.send('key.up', { key: 'shift' })
    expect(data()).toEqual([
      '1:00001a0000000000', // w
      '1:02001a0000000000', // shift + w
      '1:02001a0700000000', // shift + w + d
      '1:0200070000000000', // w let go
      '1:0000070000000000', // shift let go, d still held
    ])
  })

  it('holds at most six keys, like any keyboard', () => {
    const { hid, data } = target()
    for (const key of ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const) hid.send('key.down', { key })
    expect(data().at(-1)).toBe('1:0000040506070809')
    expect(data()).toHaveLength(6)
  })

  it('a tap while keys are held puts them back afterwards', () => {
    const { hid, data } = target()
    hid.send('key.down', { key: 'w' })
    hid.send('key.press', { key: 'r', modifiers: [] })
    expect(data()).toEqual(['1:00001a0000000000', '1:0000150000000000', '1:0000000000000000', '1:00001a0000000000'])
  })

  it('letting go of everything also lets go of held keys', () => {
    const { hid, data } = target()
    hid.send('key.down', { key: 'space' })
    hid.release()
    hid.send('key.down', { key: 'w' })
    expect(data()).toContain('1:0000000000000000')
    expect(data().at(-1)).toBe('1:00001a0000000000')
  })
})
