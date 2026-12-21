/**
 * Whether gamer mode is on screen, and with which connection. It is drawn by GamerHost next to
 * the app, not inside a tab, so no swipe in it can reach the tabs. Android app only.
 */
import { create } from 'zustand'
import { loadLayouts, saveLayouts } from '../features/gamer/layouts.ts'

export type GameLink = 'wifi' | 'bluetooth'

export const useGamer = /* @__PURE__ */ create<{ playing: GameLink | null }>(() => ({ playing: null }))

/** Opens gamer mode, with the buttons for `game` when a laptop game asked for it. */
export function playGame(link: GameLink, game?: string): void {
  if (game !== undefined) {
    const saved = loadLayouts()
    if (saved.layouts.some((l) => l.id === game)) saveLayouts({ ...saved, current: game })
  }
  useGamer.setState({ playing: link })
}

export function stopGame(): void {
  useGamer.setState({ playing: null })
}
