import { Plus } from 'lucide-react'

const QUESTIONS: { q: string; a: string }[] = [
  { q: 'Is it free?', a: 'Yes. The phone app is free and shows a few ads, never on the screens you use to control the laptop. The laptop program is free and has no ads.' },
  { q: 'Is it safe?', a: "Your phone talks straight to your laptop. There's no account, and nothing you type or watch is sent to us. A phone can only connect with a code from your laptop's own screen, or by pairing over Bluetooth." },
  { q: "My laptop doesn't show up. What now?", a: 'For Wi-Fi: check that LapClicker is open on the laptop and that both are on the same Wi-Fi. For Bluetooth: if your phone is already in the laptop’s Bluetooth list, remove it there and add it again.' },
  { q: 'Does it work with a Mac?', a: "The laptop program is for Windows 10 and 11. Bluetooth works like any wireless keyboard and mouse, so a Mac should be fine, but we've only tested it with Windows 11 so far." },
  { q: 'Can I use an iPhone?', a: "There's no iPhone app. But with LapClicker on your Windows laptop, you can scan the code it shows and use the remote in your iPhone's browser." },
  { q: "Why can't my phone use Bluetooth mode?", a: 'It needs Android 9 or later, and a few phone makers leave out the part it relies on. The app tells you if that’s the case. Wi-Fi still works.' },
]

export function Questions() {
  return (
    <section id="questions" aria-labelledby="questions-title" className="mx-auto max-w-6xl px-5 pb-20 sm:pb-28">
      <h2 id="questions-title" className="text-[clamp(2rem,5vw,3rem)] font-bold">
        Questions
      </h2>
      <div className="mt-6 border-t border-line">
        {QUESTIONS.map(({ q, a }) => (
          <details key={q} name="questions" className="group border-b border-line">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
              {q}
              <Plus className="h-5 w-5 shrink-0 text-accent transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
            </summary>
            <p className="max-w-[65ch] pb-6 text-soft">{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
