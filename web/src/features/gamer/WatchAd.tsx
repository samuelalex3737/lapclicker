/** Watch a video ad for 30 minutes of gamer mode. Says what is asked and what it gives before the tap, as Google requires. */
import { Clapperboard, Loader2 } from 'lucide-react'
import { canAddTime, usePlayTime, watchForTime } from '../../store/playTime.ts'
import { Button } from '../../ui/Button.tsx'

export function WatchAd({ again = false, primary = false }: { again?: boolean; primary?: boolean }) {
  const { leftMs, busy, problem } = usePlayTime()
  if (!canAddTime(leftMs)) return null
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant={primary ? 'primary' : 'secondary'}
        size={primary ? 'lg' : 'md'}
        className="land:min-h-12 land:px-3 land:text-sm"
        disabled={busy}
        icon={busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Clapperboard className="h-5 w-5" aria-hidden="true" />}
        onClick={() => void watchForTime()}
      >
        {busy ? 'Loading the ad...' : again ? 'Watch an ad for 30 more minutes' : 'Watch an ad, play 30 minutes'}
      </Button>
      {problem !== null && (
        <p role="alert" className="text-center text-sm text-[var(--color-danger)]">
          {problem}
        </p>
      )}
    </div>
  )
}
