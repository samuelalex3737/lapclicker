import { create } from 'zustand'

/** How many bottom sheets are open. Ads are drawn over the page, so banners step aside for them. */
export const useOpenSheets = /* @__PURE__ */ create<{ count: number }>(() => ({ count: 0 }))

export function sheetOpened(): () => void {
  useOpenSheets.setState((s) => ({ count: s.count + 1 }))
  return () => {
    useOpenSheets.setState((s) => ({ count: s.count - 1 }))
  }
}
