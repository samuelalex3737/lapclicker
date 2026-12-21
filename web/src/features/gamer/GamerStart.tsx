/** Where gamer mode starts: play with Premium or with time from a video ad, and how to get either. */
import { Bluetooth, Crown, Gamepad2, Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { periodWords } from '../../lib/billing.ts'
import { playGame, type GameLink } from '../../store/gamer.ts'
import { timeWords, usePlayTime } from '../../store/playTime.ts'
import { buyPremium, restorePremium, startPremium, usePremium } from '../../store/premium.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/primitives.tsx'
import { GamerArt } from './GamerArt.tsx'
import { WatchAd } from './WatchAd.tsx'

export function GamerStart({ mode }: { mode: GameLink }) {
  const premium = usePremium((s) => s.premium)
  const leftMs = usePlayTime((s) => s.leftMs)
  const start = (
    <Button
      variant="primary"
      size="lg"
      icon={<Gamepad2 className="h-5 w-5" aria-hidden="true" />}
      onClick={() => {
        playGame(mode)
      }}
    >
      Start gamer mode
    </Button>
  )

  return (
    <div className="flex flex-col gap-3 short:gap-2">
      {/* Sideways the offer stands beside the text, so its buttons are in sight. */}
      <Card className="flex flex-col gap-3 short:gap-2 land:grid land:grid-cols-2 land:items-center land:gap-x-4 land:gap-y-2">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-surface-strong)]" aria-hidden="true">
            <Gamepad2 className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-lg font-semibold">Gamer mode</h2>
            <p className="text-sm text-[var(--color-text-secondary)]">Move with your left thumb, aim and shoot with your right.</p>
          </div>
        </div>
        <GamerArt className="mx-auto w-full max-w-[17rem] short:hidden land:hidden" />
        <p className="text-sm text-[var(--color-text-secondary)] land:col-start-1">
          Ready for Valorant and Krunker, or set the buttons for any game: jump, crouch, shoot, scope and up to 8 more.
        </p>
        <div className="flex flex-col gap-3 short:gap-2 land:col-start-2 land:row-span-2 land:row-start-1 land:gap-2">
          {(premium || leftMs > 0) && start}
          {!premium && (
            <>
              {leftMs > 0 && <p className="text-center text-sm text-[var(--color-text-secondary)]">{timeWords(leftMs)} left. The clock only runs while you play.</p>}
              <WatchAd again={leftMs > 0} primary={leftMs === 0} />
              <PremiumOffer />
            </>
          )}
        </div>
      </Card>
      <Card className="flex items-start gap-3 short:p-3">
        <Bluetooth className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-text-secondary)]" aria-hidden="true" />
        <p className="text-sm text-[var(--color-text-secondary)]">
          {mode === 'bluetooth'
            ? 'In Bluetooth mode your phone is a real keyboard and mouse to the laptop, so games with anti-cheat, like Valorant, see it like any other.'
            : 'For games with anti-cheat, like Valorant, use Bluetooth mode: the laptop then sees a real keyboard and mouse. Browser games like Krunker work over Wi-Fi too.'}
        </p>
      </Card>
    </div>
  )
}

function PremiumOffer() {
  const { product, busy, error, message } = usePremium()
  useEffect(() => {
    if (product === null) void startPremium()
  }, [product])
  const trial = periodWords(product?.trial)
  const onSale = product?.available === true && product.price !== undefined

  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-control)] bg-[var(--color-surface-strong)] p-3 land:gap-2 land:p-2.5">
      <div className="flex items-center gap-2">
        <Crown className="h-5 w-5 text-[var(--color-warn)]" aria-hidden="true" />
        <p className="font-semibold">No limit with Premium</p>
      </div>
      {product === null ? (
        <p className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Checking the price with Google Play...
        </p>
      ) : onSale ? (
        <p className="text-sm">
          <span className="text-lg font-semibold">{product.price}</span> a month
          {trial !== null && <span className="text-[var(--color-text-secondary)]">, {trial} free first</span>}. Cancel any time in Google Play.
        </p>
      ) : (
        <p className="text-sm text-[var(--color-text-secondary)]">Premium isn&apos;t on sale on this phone yet. It needs the Google Play Store.</p>
      )}
      {message !== null && (
        <p role="status" className="text-sm text-[var(--color-success)]">
          {message}
        </p>
      )}
      {error !== null && (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button className="flex-1" disabled={!onSale || busy} onClick={() => void buyPremium()}>
          {trial !== null ? 'Try it free' : 'Get Premium'}
        </Button>
        <Button className="flex-1" disabled={busy} onClick={() => void restorePremium()}>
          Restore purchase
        </Button>
      </div>
    </div>
  )
}
