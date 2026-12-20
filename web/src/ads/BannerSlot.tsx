/**
 * Room for a banner on a calm screen (Android app only). The banner itself is drawn by
 * AdMob on top of the page, so this keeps an empty strip of the same height where it sits:
 * nothing on the page is ever under the ad.
 */
import { useEffect, useRef, useState } from 'react'
import { useOpenSheets } from '../ui/openSheets.ts'
import { ads, useBannerHeight } from './ads.ts'
import { bannersAllowed, type BannerPlace } from './rules.ts'

function viewport() {
  return { width: window.innerWidth, height: window.innerHeight }
}

export function BannerSlot({ place }: { place: BannerPlace | null }) {
  const ref = useRef<HTMLDivElement>(null)
  const height = useBannerHeight((s) => s.height)
  const [size, setSize] = useState(viewport)
  const sheetOpen = useOpenSheets((s) => s.count > 0)
  const active = __ANDROID__ && place !== null && !sheetOpen && bannersAllowed(size)

  useEffect(() => {
    if (!__ANDROID__) return
    const onResize = () => {
      setSize(viewport())
    }
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
    }
  }, [])

  useEffect(() => {
    if (!active) {
      void ads.noBanner()
      return
    }
    const rect = ref.current?.getBoundingClientRect()
    // The space between the strip's bottom edge and the bottom of the screen (the tab bar).
    const margin = rect === undefined ? 0 : window.innerHeight - rect.bottom
    void ads.banner(place, margin)
    return () => {
      void ads.noBanner()
    }
  }, [active, place, size])

  if (!active) return null
  return <div ref={ref} data-testid="ad-slot" data-place={place} aria-hidden="true" className="shrink-0" style={{ height }} />
}
