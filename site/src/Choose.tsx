/** What to install, and what each choice gives. Its buttons open the matching steps below. */
import { ArrowDown, Check, Globe, Laptop, Plus, Smartphone, type LucideIcon } from 'lucide-react'
import type { WayId } from './Start.tsx'

interface Choice {
  way: WayId
  icons: [LucideIcon, LucideIcon?]
  title: string
  text: string
  gives: string[]
  best?: boolean
}

const CHOICES: Choice[] = [
  {
    way: 'bluetooth',
    icons: [Smartphone],
    title: 'Only the Android app',
    text: 'Connects over Bluetooth. Nothing to install on the laptop.',
    gives: ['Mouse and scrolling', 'Keyboard and shortcuts', 'Play, pause and volume'],
  },
  {
    way: 'wifi',
    icons: [Smartphone, Laptop],
    title: 'The Android app and the laptop program',
    text: 'Connects over Wi-Fi. Bluetooth is still there when you want it.',
    gives: ['Everything Bluetooth does', "See your laptop's screen", "See what's playing", 'Open apps and websites', 'Send photos and files'],
    best: true,
  },
  {
    way: 'browser',
    icons: [Laptop, Globe],
    title: 'Only the laptop program',
    text: "Opens in your phone's browser over Wi-Fi. This is the way for iPhones.",
    gives: ['The Wi-Fi remote', 'No app on the phone', 'No Bluetooth'],
  },
]

export function Choose({ onPick }: { onPick: (way: WayId) => void }) {
  return (
    <section id="choose" aria-labelledby="choose-title" className="mx-auto max-w-6xl px-5 pt-14 sm:pt-20">
      <h2 id="choose-title" className="text-[clamp(2rem,5vw,3rem)] font-bold">
        What should I install?
      </h2>
      <p className="mt-3 max-w-[56ch] text-soft">Your phone is always the remote. The laptop program is free, and it adds everything Bluetooth can't do.</p>
      <ul className="mt-8 grid gap-4 lg:grid-cols-3">
        {CHOICES.map(({ way, icons: [First, Second], title, text, gives, best = false }) => (
          <li key={way} className={`flex flex-col rounded-3xl border bg-card p-6 ${best ? 'border-accent' : 'border-line'}`}>
            <div className="flex min-h-8 items-center gap-2 text-accent">
              <First className="h-7 w-7" aria-hidden="true" />
              {Second !== undefined && (
                <>
                  <Plus className="h-4 w-4 text-soft" aria-hidden="true" />
                  <Second className="h-7 w-7" aria-hidden="true" />
                </>
              )}
              {best && <span className="ml-auto rounded-full bg-accent px-3 py-1 text-xs font-semibold text-on-accent">Does the most</span>}
            </div>
            <h3 className="mt-4 text-xl font-semibold">{title}</h3>
            <p className="mt-2 text-soft">{text}</p>
            <ul className="mt-4 mb-5 grid gap-2">
              {gives.map((g) => (
                <li key={g} className="flex items-start gap-2.5">
                  {g === 'No Bluetooth' ? (
                    <Plus className="mt-1 h-4.5 w-4.5 shrink-0 rotate-45 text-soft" aria-hidden="true" />
                  ) : (
                    <Check className="mt-1 h-4.5 w-4.5 shrink-0 text-accent" aria-hidden="true" />
                  )}
                  {g}
                </li>
              ))}
            </ul>
            <a
              href="#start"
              aria-label={`Show the steps: ${title}`}
              className="mt-auto flex min-h-12 items-center justify-center gap-2 rounded-full bg-wash px-5 font-semibold hover:bg-accent hover:text-on-accent"
              onClick={() => {
                onPick(way)
              }}
            >
              Show the steps
              <ArrowDown className="h-4.5 w-4.5" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
