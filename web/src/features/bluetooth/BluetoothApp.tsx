/**
 * Android app, Bluetooth mode: the phone is the laptop's Bluetooth keyboard and mouse. Same
 * trackpad and keys as Wi-Fi mode; what needs the laptop program (screen, Now Playing, files...)
 * isn't here.
 */
import { Captions, FastForward, Gamepad2, Keyboard, Laptop, Maximize, Music2, Play, Rewind, SkipBack, SkipForward, Touchpad, Volume1, Volume2, VolumeX, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { BannerSlot } from '../../ads/BannerSlot.tsx'
import { ConnectedTo } from '../../app/ConnectedTo.tsx'
import { ModeSwitch } from '../../app/ModeSwitch.tsx'
import { NavBar } from '../../app/TabBar.tsx'
import { ThemeToggle } from '../../app/ThemeToggle.tsx'
import { lapclickerBluetooth } from '../../lib/bluetoothNative.ts'
import { haptic } from '../../lib/haptics.ts'
import type { HostOs } from '../../lib/keys.ts'
import type { KeyName } from '../../lib/protocol.ts'
import { bluetoothTarget, setBluetoothOs, startBluetooth, useBluetooth, useUpgrade } from '../../store/bluetooth.ts'
import { Button } from '../../ui/Button.tsx'
import { Card, SegmentedControl, StatusPill } from '../../ui/primitives.tsx'
import { KeyPad } from '../keyboard/KeyPad.tsx'
import { Trackpad } from '../trackpad/Trackpad.tsx'
import { GamerStart } from '../gamer/GamerStart.tsx'
import { BluetoothSetup } from './BluetoothSetup.tsx'
import { UpgradeCard, UpgradeSheet, WifiTease } from './WifiUpgrade.tsx'

type Tab = 'trackpad' | 'keys' | 'media' | 'games' | 'laptop'

const TABS: { id: Tab; label: string; Icon: LucideIcon }[] = [
  { id: 'trackpad', label: 'Trackpad', Icon: Touchpad },
  { id: 'keys', label: 'Keys', Icon: Keyboard },
  { id: 'media', label: 'Media', Icon: Music2 },
  { id: 'games', label: 'Games', Icon: Gamepad2 },
  { id: 'laptop', label: 'Laptop', Icon: Laptop },
]

/** What Wi-Fi mode would add on each control tab. */
const TEASES: Partial<Record<Tab, string>> = {
  trackpad: "See your laptop's screen here",
  keys: 'Open apps with one tap',
  media: "See what's playing",
}

const SYSTEMS: { value: HostOs; label: string }[] = [
  { value: 'windows', label: 'Windows' },
  { value: 'macos', label: 'Mac' },
  { value: 'linux', label: 'Linux' },
]

function MediaKey({ k, label, Icon, big = false }: { k: KeyName; label: string; Icon: LucideIcon; big?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] px-1 text-xs font-medium ring-1 ring-inset ring-[var(--color-line)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] short:min-h-20 land:min-h-[4.5rem] land:gap-1 ${big ? 'bg-[var(--color-text)] text-[var(--color-bg)]' : 'bg-[var(--color-surface-strong)] active:bg-[var(--color-line-strong)]'}`}
      onClick={() => {
        haptic('click')
        bluetoothTarget.send('key.press', { key: k, modifiers: [] })
      }}
    >
      <Icon className={big ? 'h-8 w-8' : 'h-6 w-6'} aria-hidden="true" />
      <span aria-hidden="true">{label}</span>
    </button>
  )
}

function MediaTab() {
  return (
    <div className="my-auto flex flex-col gap-3 land:gap-2">
      <h1 className="sr-only">Media</h1>
      <section aria-label="Playback" className="grid grid-cols-3 gap-2">
        <MediaKey k="media_prev" label="Previous" Icon={SkipBack} />
        <MediaKey k="media_play_pause" label="Play / pause" Icon={Play} big />
        <MediaKey k="media_next" label="Next" Icon={SkipForward} />
      </section>
      <section aria-label="Volume" className="grid grid-cols-3 gap-2">
        <MediaKey k="volume_down" label="Quieter" Icon={Volume1} />
        <MediaKey k="volume_mute" label="Mute" Icon={VolumeX} />
        <MediaKey k="volume_up" label="Louder" Icon={Volume2} />
      </section>
      {/* Plain keys that YouTube, Netflix and most video players share. */}
      <section aria-label="Video" className="grid grid-cols-4 gap-2">
        <MediaKey k="left" label="Back" Icon={Rewind} />
        <MediaKey k="right" label="Forward" Icon={FastForward} />
        <MediaKey k="c" label="Subtitles" Icon={Captions} />
        <MediaKey k="f" label="Full screen" Icon={Maximize} />
      </section>
    </div>
  )
}

function LaptopTab() {
  const hostName = useBluetooth((s) => s.status.hostName)
  const os = useBluetooth((s) => s.os)
  return (
    <div className="my-auto flex flex-col gap-3 short:gap-2 land:grid land:grid-cols-2 land:items-start">
      <h1 className="sr-only">Laptop</h1>
      <UpgradeCard />
      <Card className="flex flex-col gap-3 short:gap-2 short:p-3">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{hostName}</p>
            <p className="text-sm text-[var(--color-success)]">Connected over Bluetooth</p>
          </div>
          <Button
            onClick={() => {
              lapclickerBluetooth()
                .disconnect()
                .catch(() => undefined)
            }}
          >
            Disconnect
          </Button>
        </div>
        <SegmentedControl label="Shortcuts for" options={SYSTEMS} value={os} onChange={setBluetoothOs} />
      </Card>
    </div>
  )
}

function BluetoothRemote() {
  const [tab, setTab] = useState<Tab>('trackpad')
  const tease = TEASES[tab]
  const hostName = useBluetooth((s) => s.status.hostName)
  const os = useBluetooth((s) => s.os)
  const session = useMemo(() => ({ os, role: 'owner' as const }), [os])

  // Leaving the remote (or losing the laptop) lets go of any held button.
  useEffect(
    () => () => {
      bluetoothTarget.release()
    },
    [],
  )

  return (
    <div className="flex h-full flex-col land:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="px-4 pt-safe">
          <div className="flex min-h-12 items-center justify-center gap-2 py-1 short:py-0.5 land:py-0.5">
            <StatusPill tone="ok">
              <ConnectedTo text={hostName ?? ''} />
            </StatusPill>
            <ModeSwitch
              mode="bluetooth"
              onPick={() => {
                useUpgrade.getState().show()
              }}
            />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex min-h-0 flex-1 flex-col gap-2.5 short:gap-2 overflow-y-auto px-4 pb-3 short:pb-2 land:pb-2 md:mx-auto md:w-full md:max-w-2xl">
          {tease !== undefined && <WifiTease text={tease} />}
          {tab === 'trackpad' ? (
            <Trackpad client={bluetoothTarget} session={session} airMouse={false} />
          ) : tab === 'keys' ? (
            <>
              <h1 className="sr-only">Keys</h1>
              <KeyPad target={bluetoothTarget} os={os} />
            </>
          ) : tab === 'media' ? (
            <MediaTab />
          ) : tab === 'games' ? (
            <>
              <h1 className="sr-only">Games</h1>
              <GamerStart target={bluetoothTarget} mode="bluetooth" />
            </>
          ) : (
            <LaptopTab />
          )}
        </main>
        {/* The Laptop tab is a calm screen; the control tabs never carry an ad. */}
        <BannerSlot place={tab === 'laptop' ? 'laptops' : null} />
      </div>
      <UpgradeSheet />
      <NavBar items={TABS} active={tab} onPick={setTab} />
    </div>
  )
}

export function BluetoothApp() {
  const connected = useBluetooth((s) => s.status.state === 'connected')
  useEffect(() => {
    // Reopened in Bluetooth mode: take the keyboard role back and reconnect.
    if (useBluetooth.getState().status.state === 'off') void startBluetooth()
  }, [])
  return connected ? <BluetoothRemote /> : <BluetoothSetup />
}
