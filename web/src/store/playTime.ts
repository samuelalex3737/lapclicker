/**
 * Gamer mode without Premium: watching a video ad gives 30 minutes. The minutes are used up only
 * while someone is really playing, so a phone call or a lost connection costs nothing.
 * Kept on the phone. Android app only.
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import { ads } from '../ads/ads.ts'
import { usePremium } from './premium.ts'

const KEY = 'lapclicker.playTime'
export const PER_AD_MS = 30 * 60_000
/** As much as can be saved up: four ads. */
export const MOST_MS = 4 * PER_AD_MS
const TICK_MS = 1000

interface PlayTime {
  leftMs: number
  /** An ad is loading or showing. */
  busy: boolean
  problem: string | null
}

/** A stored value anyone can trust: a number of milliseconds, never more than can be saved up. */
export function readLeft(stored: string | null): number {
  const value = Number(stored)
  return Number.isFinite(value) && value > 0 ? Math.min(value, MOST_MS) : 0
}

function remembered(): number {
  if (!__ANDROID__) return 0
  try {
    return readLeft(localStorage.getItem(KEY))
  } catch {
    return 0
  }
}

export const usePlayTime = /* @__PURE__ */ create<PlayTime>(() => ({ leftMs: /* @__PURE__ */ remembered(), busy: false, problem: null }))

function setLeft(leftMs: number): void {
  usePlayTime.setState({ leftMs })
  try {
    localStorage.setItem(KEY, String(Math.round(leftMs)))
  } catch {
    // Not remembered: the minutes last until the app closes.
  }
}

/** Uses up time played. A tick that comes late (the phone slept) counts as one second or two, not as hours. */
export function played(ms: number): void {
  const { leftMs } = usePlayTime.getState()
  if (leftMs > 0) setLeft(Math.max(0, leftMs - Math.min(Math.max(ms, 0), 2 * TICK_MS)))
}

/** Room for a whole ad's worth: nobody watches one for less than it promises. */
export function canAddTime(leftMs: number): boolean {
  return leftMs + PER_AD_MS <= MOST_MS
}

export function timeWords(leftMs: number): string {
  return leftMs > 60_000 ? `${String(Math.ceil(leftMs / 60_000))} min` : `${String(Math.ceil(leftMs / 1000))} s`
}

/** Shows a video ad the person asked for, and adds the time only if they watched it. */
export async function watchForTime(): Promise<void> {
  if (!__ANDROID__) return
  const { busy, leftMs } = usePlayTime.getState()
  if (busy || !canAddTime(leftMs)) return
  usePlayTime.setState({ busy: true, problem: null })
  const result = await ads.reward()
  if (result === 'earned') setLeft(usePlayTime.getState().leftMs + PER_AD_MS)
  usePlayTime.setState({
    busy: false,
    problem:
      result === 'earned'
        ? null
        : result === 'skipped'
          ? 'The ad was closed early, so no time was added.'
          : "There's no ad to show right now. Check your internet, or try again in a few minutes.",
  })
}

/** With Premium there is no clock; without it, there must be time left. */
export function useMayPlay(): boolean {
  const premium = usePremium((s) => s.premium)
  const left = usePlayTime((s) => s.leftMs > 0)
  return premium || left
}

/** Runs the clock while `playing`. */
export function usePlayClock(playing: boolean): void {
  const premium = usePremium((s) => s.premium)
  const running = playing && !premium
  useEffect(() => {
    if (!running) return
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      if (document.visibilityState === 'visible') played(now - last)
      last = now
    }, TICK_MS)
    return () => {
      clearInterval(timer)
    }
  }, [running])
}
