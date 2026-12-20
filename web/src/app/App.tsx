import { MotionConfig } from 'motion/react'
import { PairScreen } from '../features/pairing/PairScreen.tsx'
import { client, takePairCode, useConnection } from '../store/remote.ts'
import { ToastHost } from '../ui/Toast.tsx'
import { AndroidApp } from './AndroidApp.tsx'
import { Shell } from './Shell.tsx'
import { Splash } from './Splash.tsx'
import { useReconnectOnWake } from './useReconnectOnWake.ts'

const initialPairCode = __ANDROID__ ? null : takePairCode()

/** The page the laptop serves to phone browsers. */
function BrowserApp() {
  const status = useConnection((s) => s.status)
  const session = useConnection((s) => s.session)
  useReconnectOnWake(initialPairCode)

  const pairing = status.kind === 'unpaired' || status.kind === 'pairing'

  return (
    <MotionConfig reducedMotion="user">
      <ToastHost />
      {pairing ? (
        <main className="mx-auto flex h-full max-w-md flex-col justify-center px-4 pt-safe pb-safe">
          <PairScreen
            error={status.kind === 'unpaired' ? status.error : null}
            busy={status.kind === 'pairing'}
            onPair={(code) => {
              client.pair(code)
            }}
          />
        </main>
      ) : session === null ? (
        <Splash status={status} />
      ) : (
        <Shell />
      )}
    </MotionConfig>
  )
}

/** One codebase, two builds: the Android app's root is dropped from the browser build. */
export const App = __ANDROID__ ? AndroidApp : BrowserApp
