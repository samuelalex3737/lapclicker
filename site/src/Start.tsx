/** The instructions: pick how to connect, see the three steps. */
import { Bluetooth, Globe, Wifi, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'

export type WayId = 'bluetooth' | 'wifi' | 'browser'

interface Way {
  id: WayId
  Icon: LucideIcon
  name: string
  tag: string
  steps: { title: string; text: ReactNode }[]
}

/** The exact words on a button, so they're easy to spot in the app. */
function B({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-ink">{children}</strong>
}

const WAYS: [Way, Way, Way] = [
  {
    id: 'bluetooth',
    Icon: Bluetooth,
    name: 'Bluetooth',
    tag: 'With only the Android app',
    steps: [
      { title: 'Open the app', text: <>Install LapClicker on your Android phone and tap <B>Use Bluetooth</B>.</> },
      { title: 'Make your phone visible', text: <>Tap <B>Make this phone visible</B> and allow it.</> },
      { title: 'Add it on the laptop', text: <>Open Bluetooth settings on the laptop, choose <B>Add device</B>, then pick your phone.</> },
    ],
  },
  {
    id: 'wifi',
    Icon: Wifi,
    name: 'Wi-Fi',
    tag: 'With the Android app and the laptop program',
    steps: [
      { title: 'Install both', text: 'Get the app on your phone and LapClicker on your Windows laptop.' },
      { title: 'Use the same Wi-Fi', text: 'Connect your phone to the Wi-Fi your laptop is on.' },
      { title: 'Scan the code', text: <>Tap <B>Scan QR code</B> in the app and point your phone at the laptop. You can also type the 6 digits. You only do this once.</> },
    ],
  },
  {
    id: 'browser',
    Icon: Globe,
    name: 'Browser',
    tag: 'With only the laptop program, for iPhones too',
    steps: [
      { title: 'Install it on the laptop', text: 'Get LapClicker on your Windows laptop. It opens a page with a QR code.' },
      { title: 'Use the same Wi-Fi', text: 'Connect your phone to the Wi-Fi your laptop is on.' },
      { title: 'Scan the code', text: "Point your phone's camera at the QR code and open the link. The remote is ready." },
    ],
  },
]

export function Start({ picked, onPick }: { picked: WayId; onPick: (way: WayId) => void }) {
  const way = WAYS.find((w) => w.id === picked) ?? WAYS[0]
  return (
    <section id="start" aria-labelledby="start-title" className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
      <h2 id="start-title" className="text-[clamp(2rem,5vw,3rem)] font-bold">
        Start in three steps
      </h2>
      <p className="mt-3 max-w-[52ch] text-soft">Pick how you want to connect. You can change it later.</p>

      <div role="radiogroup" aria-label="How to connect" className="mt-8 grid max-w-lg grid-cols-3 rounded-full border border-line bg-card p-1.5">
        {WAYS.map((w) => (
          <button
            key={w.id}
            type="button"
            role="radio"
            aria-checked={w.id === picked}
            className={`relative flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full font-semibold transition-colors ${w.id === picked ? 'text-on-accent' : ''}`}
            onClick={() => {
              onPick(w.id)
            }}
          >
            {w.id === picked && (
              <motion.span layoutId="way" className="absolute inset-0 rounded-full bg-accent" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />
            )}
            <w.Icon className="relative h-5 w-5 max-[430px]:hidden" aria-hidden="true" />
            <span className="relative">{w.name}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={way.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <p className="mt-8 font-semibold">{way.tag}</p>
          <ol className="mt-4 grid gap-3 md:grid-cols-3 md:gap-4">
            {way.steps.map((step, i) => (
              <li key={step.title} className="flex gap-4 rounded-3xl border border-line bg-card p-5 md:flex-col md:p-6">
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wash font-bold text-accent">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-soft">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </motion.div>
      </AnimatePresence>
    </section>
  )
}
