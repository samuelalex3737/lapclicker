/** Where gamer mode starts: the button to play with Premium, or what Premium is and how to get it. */
import { Bluetooth, Crown, Gamepad2, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { periodWords } from '../../lib/billing.ts'
import type { InputTarget } from '../../lib/ws.ts'
import { buyPremium, restorePremium, startPremium, usePremium } from '../../store/premium.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/primitives.tsx'
import { GamerMode } from './GamerMode.tsx'

export function GamerStart({ target, mode }: { target: InputTarget; mode: 'wifi' | 'bluetooth' }) {
  const premium = usePremium((s) => s.premium)
  const [playing, setPlaying] = useState(false)

  return (
    <div className="flex flex-col gap-3 short:gap-2">
      <Card className="flex flex-col gap-3 short:gap-2">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-surface-strong)]" aria-hidden="true">
            <Gamepad2 className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-lg font-semibold">Gamer mode</h2>
            <p className="text-sm text-[var(--color-text-secondary)]">Move with your left thumb, aim and shoot with your right.</p>
          </div>
        </div>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Ready for Valorant and Krunker, or set the buttons for any game: jump, crouch, shoot, scope and up to 8 more.
        </p>
        {premium ? (
          <Button
            variant="primary"
            size="lg"
            icon={<Gamepad2 className="h-5 w-5" aria-hidden="true" />}
            onClick={() => {
              setPlaying(true)
            }}
          >
            Start gamer mode
          </Button>
        ) : (
          <PremiumOffer />
        )}
      </Card>
      <Card className="flex items-start gap-3 short:p-3">
        <Bluetooth className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-text-secondary)]" aria-hidden="true" />
        <p className="text-sm text-[var(--color-text-secondary)]">
          {mode === 'bluetooth'
            ? 'In Bluetooth mode your phone is a real keyboard and mouse to the laptop, so games with anti-cheat, like Valorant, see it like any other.'
            : 'For games with anti-cheat, like Valorant, use Bluetooth mode: the laptop then sees a real keyboard and mouse. Browser games like Krunker work over Wi-Fi too.'}
        </p>
      </Card>
      {playing && (
        <GamerMode
          target={target}
          onClose={() => {
            setPlaying(false)
          }}
        />
      )}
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
    <div className="flex flex-col gap-3 rounded-[var(--radius-control)] bg-[var(--color-surface-strong)] p-3">
      <div className="flex items-center gap-2">
        <Crown className="h-5 w-5 text-[var(--color-warn)]" aria-hidden="true" />
        <p className="font-semibold">Part of LapClicker Premium</p>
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
        <Button className="flex-1" variant="primary" disabled={!onSale || busy} onClick={() => void buyPremium()}>
          {trial !== null ? 'Try it free' : 'Get Premium'}
        </Button>
        <Button className="flex-1" disabled={busy} onClick={() => void restorePremium()}>
          Restore purchase
        </Button>
      </div>
    </div>
  )
}
