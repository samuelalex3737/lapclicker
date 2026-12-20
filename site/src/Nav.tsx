import { Moon, Sun } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { Logo } from './Logo.tsx'

const ITEMS = [
  { href: '/#start', label: 'How to start' },
  { href: '/#questions', label: 'Questions' },
]

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const toggle = () => {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('lapclicker.site.theme', next)
    } catch {
      // Private window: it lasts until the page is closed.
    }
    setDark(!dark)
  }
  return { dark, toggle }
}

/** One floating pill: the mark, two links whose highlight slides between them, and sun or moon. */
export function Nav() {
  const { dark, toggle } = useTheme()
  const [over, setOver] = useState<string | null>(null)
  return (
    <header className="sticky top-3 z-30 mx-auto mt-3 w-fit max-w-[calc(100%-1.5rem)]">
      <nav
        aria-label="Main"
        className="flex items-center gap-0.5 rounded-full border border-line bg-card/85 p-1.5 shadow-[0_8px_30px_-12px_rgb(20_20_60/0.35)] backdrop-blur-lg"
        onPointerLeave={() => {
          setOver(null)
        }}
      >
        <a href="/" aria-label="LapClicker home" className="flex min-h-11 items-center gap-2 rounded-full pr-2 pl-1 font-semibold sm:mr-1 max-[380px]:pr-1">
          <Logo size={34} />
          <span className="max-[430px]:sr-only">LapClicker</span>
        </a>
        {ITEMS.map(({ href, label }) => (
          <a
            key={href}
            href={href}
            className="relative flex min-h-11 items-center rounded-full px-3.5 text-[0.9375rem] font-medium whitespace-nowrap max-[380px]:px-2 max-[380px]:text-sm"
            onPointerEnter={() => {
              setOver(href)
            }}
            onFocus={() => {
              setOver(href)
            }}
            onBlur={() => {
              setOver(null)
            }}
          >
            {over === href && (
              <motion.span
                layoutId="nav-pill"
                className="absolute inset-0 rounded-full bg-wash"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{label}</span>
          </a>
        ))}
        <button
          type="button"
          aria-label={dark ? 'Use light mode' : 'Use dark mode'}
          className="ml-0.5 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-wash"
          onClick={toggle}
        >
          {dark ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
        </button>
      </nav>
    </header>
  )
}
