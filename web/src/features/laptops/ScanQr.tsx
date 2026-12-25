/** Android app: point the phone at the QR code on the laptop, and it pairs without typing. */
import { CameraOff, X } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { haptic } from '../../lib/haptics.ts'
import { parsePairLink, type PairLink } from '../../lib/pairLink.ts'
import { watchForQr, type CameraProblem } from '../../lib/qrCamera.ts'
import { Button } from '../../ui/Button.tsx'
import { sheetOpened } from '../../ui/openSheets.ts'

const PROBLEMS: Record<CameraProblem, { title: string; text: string }> = {
  denied: {
    title: 'LapClicker needs the camera to scan',
    text: "Tap Try again and allow it. If your phone doesn't ask, turn on Camera for LapClicker in the phone's settings.",
  },
  missing: {
    title: "The camera isn't available",
    text: 'Another app may be using it. You can also type the 6-digit code from the laptop.',
  },
}

export function ScanQr({ onFound, onClose }: { onFound: (link: PairLink) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const [problem, setProblem] = useState<CameraProblem | null>(null)
  const [other, setOther] = useState(false)
  const [tries, setTries] = useState(0)
  const [visible, setVisible] = useState(() => !document.hidden)

  // Banners are drawn over the page by Android, so they step aside.
  useEffect(() => sheetOpened(), [])

  const close = useEffectEvent(onClose)
  useEffect(() => {
    closeButton.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    // The camera is never on while the app is in the background.
    const onVisibility = () => {
      setVisible(!document.hidden)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const seen = useEffectEvent((text: string): boolean => {
    const link = parsePairLink(text)
    setOther(link === null)
    if (link === null) return false
    haptic('dragLock')
    onFound(link)
    return true
  })
  useEffect(() => {
    if (!visible || video.current === null) return
    let done = false
    const stop = watchForQr(video.current, {
      text: (text) => {
        // One pairing per scan, however many pictures show the code.
        if (!done) done = seen(text)
      },
      problem: setProblem,
    })
    return stop
  }, [tries, visible])

  return (
    <div role="dialog" aria-modal="true" aria-label="Scan QR code" data-no-swipe className="fixed inset-0 z-50 overflow-hidden bg-black text-white">
      <video ref={video} muted playsInline aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
      {problem === null && (
        <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
          <div className="aspect-square w-[min(68vw,46dvh)] rounded-[28px] ring-4 ring-white shadow-[0_0_0_100vmax_rgb(0_0_0/0.6)]" />
        </div>
      )}
      <div className="relative flex h-full flex-col items-center justify-between px-4 pt-safe pb-safe">
        <div className="flex w-full items-center gap-3 py-2">
          <button
            ref={closeButton}
            type="button"
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/70 ring-1 ring-white/30 ring-inset outline-none focus-visible:ring-2 focus-visible:ring-white"
            onClick={onClose}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="text-lg font-semibold">Scan QR code</h1>
        </div>
        {problem === null ? (
          <p role="status" className="mb-3 max-w-sm rounded-2xl bg-black/80 px-4 py-3 text-center text-sm">
            {other
              ? "That's another QR code. Scan the one LapClicker shows on the laptop."
              : 'On the laptop, click the LapClicker icon near the clock, then Pair a phone. Point your phone at the QR code.'}
          </p>
        ) : (
          <div role="alert" className="my-auto flex max-w-sm flex-col items-center gap-3 text-center">
            <CameraOff className="h-10 w-10 text-white/70" aria-hidden="true" />
            <p className="text-lg font-semibold">{PROBLEMS[problem].title}</p>
            <p className="text-sm text-white/80">{PROBLEMS[problem].text}</p>
            <Button
              variant="primary"
              onClick={() => {
                setProblem(null)
                setTries((n) => n + 1)
              }}
            >
              Try again
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
