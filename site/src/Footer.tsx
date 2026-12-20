import { ArrowUpRight } from 'lucide-react'
import { LINKS } from './links.ts'

const PERSONAL = [
  { href: LINKS.linkedin, label: 'LinkedIn' },
  { href: LINKS.portfolio, label: 'Portfolio' },
]

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-lg font-semibold">Created by Samuel Alex</p>
          <ul className="mt-1 flex flex-wrap gap-x-5">
            {PERSONAL.map(({ href, label }) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-1 font-medium text-accent underline-offset-4 hover:underline">
                  {label}
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
        <a href="/privacy/" className="flex min-h-11 items-center text-soft underline-offset-4 hover:underline">
          Privacy policy
        </a>
      </div>
    </footer>
  )
}
