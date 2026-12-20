/**
 * Android app only: the saved laptops (encrypted on the phone) and the laptops currently
 * announcing themselves on the Wi-Fi.
 */
import { create } from 'zustand'
import { EMPTY_BOOK, LaptopBook, parseBook, type BookData } from '../lib/laptopBook.ts'
import { lapclickerNative, type FoundLaptop } from '../lib/native.ts'

const BOOK_KEY = 'laptops.v1'

function save(data: BookData): void {
  lapclickerNative().secureSet({ key: BOOK_KEY, value: JSON.stringify(data) }).catch(() => {
    // Storage failed (rare): the phone stays paired until the app is closed.
  })
}

export const book = /* @__PURE__ */ new LaptopBook(EMPTY_BOOK, save)

/** Read the saved laptops before the app starts talking to one. */
export async function loadBook(): Promise<void> {
  try {
    const { value } = await lapclickerNative().secureGet({ key: BOOK_KEY })
    book.hydrate(parseBook(value))
  } catch {
    book.hydrate(EMPTY_BOOK)
  }
}

/** Saved laptops and the current one, for React. */
export const useBook = /* @__PURE__ */ create<{
  laptops: ReturnType<LaptopBook['list']>
  current: ReturnType<LaptopBook['current']>
  pairing: ReturnType<LaptopBook['pairing']>
}>((set) => {
  const read = () => ({ laptops: book.list(), current: book.current(), pairing: book.pairing() })
  book.subscribe(() => {
    set(read())
  })
  return read()
})

/** The laptop list was opened from the connecting screen (closes once a laptop connects). */
export const usePicker = /* @__PURE__ */ create<{ open: boolean }>(() => ({ open: false }))

/** Laptops seen on the network since discovery started (newest information wins). */
export const useFound = /* @__PURE__ */ create<{ found: FoundLaptop[] }>(() => ({ found: [] }))

let started = false

/**
 * Listen for LapClicker laptops on the Wi-Fi. `onMoved` runs when the laptop in use shows up
 * at a new address, so the app can reconnect there at once.
 */
export async function startDiscovery(onMoved: () => void): Promise<void> {
  if (started) return
  started = true
  const native = lapclickerNative()
  await native.addListener('laptopFound', (laptop) => {
    useFound.setState((s) => ({ found: [...s.found.filter((f) => f.agentId !== laptop.agentId), laptop] }))
    if (book.found(laptop)) onMoved()
  })
  await native.addListener('laptopLost', ({ agentId }) => {
    useFound.setState((s) => ({ found: s.found.filter((f) => f.agentId !== agentId) }))
  })
  try {
    await native.startDiscovery()
  } catch {
    // No discovery (for example the permission was refused): laptops can still be added by address.
  }
}
