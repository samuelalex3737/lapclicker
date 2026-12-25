/**
 * The Android app's root: its laptop list (store/laptops.ts) instead of the browser pairing
 * screen, discovery of laptops on the Wi-Fi, Bluetooth mode, and its ads. Not part of the
 * browser build.
 */
import { MotionConfig } from 'motion/react'
import { useEffect, useState } from 'react'
import { ads } from '../ads/ads.ts'
import { BluetoothApp } from '../features/bluetooth/BluetoothApp.tsx'
import { GamerHost, GamerIntro } from '../features/gamer/GamerHost.tsx'
import { PickLaptop } from '../features/laptops/PickLaptop.tsx'
import { startBluetooth, useBluetooth } from '../store/bluetooth.ts'
import { startPremium } from '../store/premium.ts'
import { book, startDiscovery, useBook, usePicker } from '../store/laptops.ts'
import { client, useConnection } from '../store/remote.ts'
import { ToastHost } from '../ui/Toast.tsx'
import { Shell } from './Shell.tsx'
import { Splash } from './Splash.tsx'
import { useReconnectOnWake } from './useReconnectOnWake.ts'

/** A laptop was paired or Bluetooth mode was used before: never an ad on the very first start. */
function returning(): boolean {
  return book.current() !== null || useBluetooth.getState().active
}

export function AndroidApp() {
  const bluetooth = useBluetooth((s) => s.active)
  // Someone who has used the app before may get one ad per 4 hours while it loads. The app
  // connects underneath; its controls appear only once the ad is done (or wasn't in time).
  const [opening, setOpening] = useState(() => returning() && ads.openingDue())

  useEffect(() => {
    // A saved laptop seen at a new address: reconnect there straight away.
    void startPremium()
    void startDiscovery(() => {
      if (!useBluetooth.getState().active && client.getSnapshot().status.kind !== 'connected') client.restart()
    })
    if (!returning()) return
    void ads.opening().then(() => {
      setOpening(false)
    })
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <ToastHost />
      {bluetooth ? <BluetoothApp /> : <WifiApp />}
      <GamerHost />
      {!opening && !bluetooth && <GamerIntro />}
      {opening && (
        <div className="fixed inset-0 z-50 bg-[var(--color-bg)]" data-testid="opening">
          <Splash status={{ kind: 'connecting', attempt: 0 }} />
        </div>
      )}
    </MotionConfig>
  )
}

/** The remote for laptops running LapClicker. Its connection closes when it leaves the screen. */
function WifiApp() {
  const status = useConnection((s) => s.status)
  const session = useConnection((s) => s.session)
  const current = useBook((s) => s.current)
  const pendingPair = useBook((s) => s.pairing)
  // The person opened the laptop list from the connecting screen.
  const picking = usePicker((s) => s.open)
  const setPicking = (open: boolean) => {
    usePicker.setState({ open })
  }

  useReconnectOnWake(null)

  // A failed pairing keeps its pending laptop, and a laptop that removed this phone is forgotten,
  // so the list shows exactly when there is nothing to connect to (no flash at start-up).
  const choose = picking || pendingPair !== null || current === null
  return (
    <>
      {choose ? (
        <main className="mx-auto flex h-full max-w-md flex-col overflow-y-auto px-4 pt-safe pb-safe">
          {/* In the middle when it fits; otherwise it starts at the top, so all of it can be scrolled to. */}
          <div className="my-auto py-3">
            <PickLaptop
              onClose={
                picking && current !== null
                  ? () => {
                      setPicking(false)
                    }
                  : undefined
              }
            />
          </div>
        </main>
      ) : session === null ? (
        <Splash
          status={status}
          laptopName={current.name}
          onChooseLaptop={() => {
            setPicking(true)
          }}
          onUseBluetooth={() => {
            void startBluetooth()
          }}
        />
      ) : (
        <Shell />
      )}
    </>
  )
}
