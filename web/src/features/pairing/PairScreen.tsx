import { ScanQrCode } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import type { PairError } from '../../lib/ws.ts'
import { Button } from '../../ui/Button.tsx'
import { Logo } from '../../ui/Logo.tsx'

const ERRORS: Record<PairError, string> = {
  invalid_code: "That code didn't work. Check the code on your laptop and try again.",
  expired_code: 'That code has expired. Your laptop is showing a new one.',
  rate_limited: 'Too many tries. Wait a minute, then try again.',
  bad_token: 'This phone was unpaired from your laptop. Pair it again.',
  revoked: 'This phone was removed from your laptop. Pair it again.',
}

interface Props {
  error: PairError | null
  busy: boolean
  onPair: (code: string) => void
  /** The Android app names the laptop it is pairing with. */
  title?: string
  hint?: string
  /** Something other than a refused code went wrong (the Android app couldn't reach the laptop). */
  problem?: string | null
  /** Opens the QR scanner (the Android app). */
  onScan?: () => void
  /** Shown as a Back button (the Android app's laptop list). */
  onCancel?: () => void
}

export function PairScreen({
  error,
  busy,
  onPair,
  title = 'Pair with your laptop',
  hint = 'Scan the QR code shown on your laptop, or type the 6-digit code.',
  problem = null,
  onScan,
  onCancel,
}: Props) {
  const [code, setCode] = useState('')
  const wrong = error !== null ? ERRORS[error] : problem
  const ready = /^\d{6}$/.test(code) && !busy

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (ready) onPair(code)
  }

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-6 text-center" noValidate>
      <div className="flex flex-col items-center gap-4">
        <Logo size={72} />
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-base text-[var(--color-text-secondary)]">{hint}</p>
      </div>
      <label className="flex flex-col gap-2 text-left">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">Pairing code</span>
        <input
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          aria-invalid={error !== null}
          aria-describedby={wrong !== null ? 'pair-error' : undefined}
          className="min-h-16 rounded-[var(--radius-control)] bg-[var(--color-surface)] px-4 text-center text-3xl font-semibold tracking-[0.4em] tabular-nums ring-1 ring-inset ring-[var(--color-line)] outline-none placeholder:text-[var(--color-text-tertiary)] focus:ring-2 focus:ring-[var(--color-accent)]"
          placeholder="000000"
        />
      </label>
      {wrong !== null && (
        <p id="pair-error" role="alert" className="text-base text-[var(--color-danger)]">
          {wrong}
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" disabled={!ready}>
        {busy ? 'Pairing...' : 'Pair'}
      </Button>
      {onScan !== undefined && (
        <Button type="button" icon={<ScanQrCode className="h-5 w-5" aria-hidden="true" />} disabled={busy} onClick={onScan}>
          Scan QR code instead
        </Button>
      )}
      {onCancel !== undefined && (
        <Button type="button" variant="ghost" onClick={onCancel}>
          Back
        </Button>
      )}
    </form>
  )
}
