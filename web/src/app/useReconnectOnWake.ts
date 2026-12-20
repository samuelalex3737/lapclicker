import { useEffect } from 'react'
import { client } from '../store/remote.ts'

/** Start the connection (or pair with a code from the QR link), and reconnect when the phone wakes. */
export function useReconnectOnWake(pairCode: string | null): void {
  useEffect(() => {
    if (pairCode !== null) client.pair(pairCode)
    else client.start()
    const wake = () => {
      if (document.visibilityState === 'visible') client.reconnectNow()
    }
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
      client.stop()
    }
  }, [pairCode])
}
