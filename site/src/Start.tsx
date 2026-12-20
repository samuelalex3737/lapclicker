/** The instructions: pick Bluetooth or Wi-Fi, see what you get and the three steps. */
import { Bluetooth, Check, Wifi, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type ReactNode } from 'react'

interface Way {
  id: string
  Icon: LucideIcon
  name: string
  tag: string
  gives: string[]
  steps: { title: string; text: ReactNode }[]
}

/** The exact words on a button, so they're easy to spot in the app. */
function B({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-ink">{children}</strong>
}

const WAYS: [Way, Way] = [
  {
    id: 'bluetooth',
    Icon: Bluetooth,
    name: 'Bluetooth',
    tag: 'Nothing to install on the laptop',
    gives: ['Mouse and scrolling', 'Keyboard', 'Play, pause and volume'],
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
    tag: 'The full remote, with a free laptop program',
    gives: ['Everything Bluetooth does', "See your laptop's screen", "See what's playing", 'Open apps and websites', 'Send photos and files'],
    steps: [
      { title: 'Install both', text: 'Get the app on your phone and LapClicker on your Windows laptop.' },
      { title: 'Use the same Wi-Fi', text: 'Your laptop shows up in the app by itself. Tap it.' },
      { title: 'Type the code', text: 'Enter the 6 digits shown on the laptop. You only do this once.' },
    ],
  },
]

export function Start() {
  const [picked, setPicked] = useState(0)
  const way = WAYS[picked] ?? WAYS[0]
  return (
    <section id="start" aria-labelledby="start-title" className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
      <h2 id="start-title" className="text-[clamp(2rem,5vw,3rem)] font-bold">
        Start in three steps
      </h2>
      <p className="mt-3 max-w-[52ch] text-soft">Two ways to connect. Start with Bluetooth, and switch to Wi-Fi when you want more.</p>

      <div role="radiogroup" aria-label="How to connect" className="mt-8 grid max-w-md grid-cols-2 rounded-full border border-line bg-card p-1.5">
        {WAYS.map((w, i) => (
          <button
            key={w.id}
            type="button"
            role="radio"
            aria-checked={i === picked}
            className={`relative flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full font-semibold transition-colors ${i === picked ? 'text-on-accent' : ''}`}
            onClick={() => {
              setPicked(i)
            }}
          >
            {i === picked && (
              <motion.span layoutId="way" className="absolute inset-0 rounded-full bg-accent" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />
            )}
            <w.Icon className="relative h-5 w-5" aria-hidden="true" />
            <span className="relative">{w.name}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={way.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <div className="mt-8">
            <p className="font-semibold">{way.tag}</p>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2" aria-label={`What you can do over ${way.name}`}>
              {way.gives.map((g) => (
                <li key={g} className="flex items-center gap-2 text-soft">
                  <Check className="h-4.5 w-4.5 shrink-0 text-accent" aria-hidden="true" />
                  {g}
                </li>
              ))}
            </ul>
          </div>
          <ol className="mt-8 grid gap-3 md:grid-cols-3 md:gap-4">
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
