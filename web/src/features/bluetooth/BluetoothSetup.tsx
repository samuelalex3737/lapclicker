/** Bluetooth mode before a laptop is connected: permission, pairing steps and paired laptops. */
import { Bluetooth, BluetoothOff, Laptop } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { BannerSlot } from '../../ads/BannerSlot.tsx'
import { lapclickerBluetooth, type BluetoothState } from '../../lib/bluetoothNative.ts'
import { leaveBluetooth, startBluetooth, useBluetooth } from '../../store/bluetooth.ts'
import { useUi } from '../../store/ui.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/primitives.tsx'

/** States that need something from the person before pairing can start. */
const PROBLEMS: Partial<Record<BluetoothState, { title: string; body: string; action?: string }>> = {
  unsupported: {
    title: "This phone can't be a Bluetooth keyboard",
    body: 'It needs Android 9 or later, and some phone makers leave this feature out. You can still use Wi-Fi with the free LapClicker program on your laptop.',
  },
  busy: {
    title: "Android didn't allow it just now",
    body: 'Another app may be acting as a Bluetooth keyboard. Close it, then try again.',
    action: 'Try again',
  },
  noPermission: {
    title: 'Allow nearby devices',
    body: "LapClicker needs it to connect to your laptop over Bluetooth. If nothing happens when you tap Allow, turn it on under Permissions in the app's settings.",
    action: 'Allow',
  },
  bluetoothOff: {
    title: 'Bluetooth is off',
    body: 'Turn it on to connect to your laptop.',
    action: 'Turn on',
  },
}

async function makeVisible(onVisible: (visible: boolean) => void) {
  try {
    const { seconds } = await lapclickerBluetooth().makeVisible()
    onVisible(seconds > 0)
  } catch {
    useUi.getState().showToast('error', "The phone couldn't be made visible.")
  }
}

function PairSteps({ phoneName }: { phoneName: string | null }) {
  const [visible, setVisible] = useState(false)
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-semibold">Pair a laptop</h2>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-[var(--color-text-secondary)]">
        <li>Tap the button below and allow it.</li>
        <li>
          On the laptop, open Bluetooth settings and add a device. On Windows: Settings, Bluetooth & devices, Add
          device, Bluetooth.
        </li>
        <li>
          Choose <strong className="text-[var(--color-text)]">{phoneName ?? 'this phone'}</strong> and confirm on both.
        </li>
      </ol>
      <Button
        variant="primary"
        onClick={() => {
          void makeVisible(setVisible)
        }}
      >
        Make this phone visible
      </Button>
      {visible && (
        <p role="status" className="text-sm text-[var(--color-success)]">
          Visible for 2 minutes. Now add it on the laptop.
        </p>
      )}
      <p className="text-xs text-[var(--color-text-tertiary)]">
        Already paired with this phone before? Remove it from the laptop&apos;s Bluetooth list first, so the laptop sees
        the new keyboard.
      </p>
    </Card>
  )
}

function Paired({ connecting }: { connecting: string | null }) {
  const hosts = useBluetooth((s) => s.hosts)
  const failed = useBluetooth((s) => s.status.connectFailed)
  if (hosts.length === 0) return null
  return (
    <section aria-label="Paired laptops" className="flex flex-col gap-2">
      {hosts.map((h) => (
        <button
          key={h.address}
          type="button"
          disabled={connecting !== null}
          className="flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] bg-[var(--color-surface)] px-4 py-3 text-left ring-1 ring-inset ring-[var(--color-line)] active:bg-[var(--color-surface-strong)]"
          onClick={() => {
            lapclickerBluetooth()
              .connect({ address: h.address })
              .catch(() => undefined)
          }}
        >
          <Laptop className="h-6 w-6 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{h.name}</span>
            <span className="block text-sm text-[var(--color-text-secondary)]">
              {connecting === h.address ? 'Connecting...' : 'Tap to connect'}
            </span>
          </span>
        </button>
      ))}
      {failed && (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          Couldn&apos;t connect. Is the laptop on, with Bluetooth on? If it keeps failing, remove this phone from the
          laptop&apos;s Bluetooth list and pair again.
        </p>
      )}
    </section>
  )
}

export function BluetoothSetup() {
  const status = useBluetooth((s) => s.status)
  const problem = PROBLEMS[status.state]
  const Icon = problem === undefined ? Bluetooth : BluetoothOff

  let body: ReactNode
  if (problem !== undefined) {
    body = (
      <Card className="flex flex-col gap-3 text-center">
        <h2 className="font-semibold">{problem.title}</h2>
        <p className="text-sm text-[var(--color-text-secondary)]">{problem.body}</p>
        {problem.action !== undefined && (
          <Button
            variant="primary"
            onClick={() => {
              void startBluetooth()
            }}
          >
            {problem.action}
          </Button>
        )}
      </Card>
    )
  } else if (status.state === 'ready' || status.state === 'connecting') {
    body = (
      <>
        <Paired connecting={status.state === 'connecting' ? status.hostAddress : null} />
        <PairSteps phoneName={status.phoneName} />
      </>
    )
  } else {
    body = (
      <p role="status" className="text-center text-[var(--color-text-secondary)]">
        Starting Bluetooth...
      </p>
    )
  }

  return (
    <main className="mx-auto flex h-full max-w-md flex-col overflow-y-auto px-4 pt-safe pb-safe">
      <div className="my-auto flex flex-col gap-4 py-4">
        <div className="flex flex-col items-center gap-2 text-center">
          <Icon className="h-10 w-10 text-[var(--color-accent)]" aria-hidden="true" />
          <h1 className="text-2xl font-semibold tracking-tight">Bluetooth mode</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Mouse, keyboard and media keys. Nothing to install on the laptop.
          </p>
        </div>
        {body}
        <Button variant="ghost" onClick={leaveBluetooth}>
          Use Wi-Fi instead
        </Button>
        <BannerSlot place="picker" />
      </div>
    </main>
  )
}
