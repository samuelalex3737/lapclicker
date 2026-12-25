import { Laptop, Smartphone, type LucideIcon } from 'lucide-react'
import { LINKS } from './links.ts'

function StoreButton({ href, Icon, small, big, main = false }: { href: string | null; Icon: LucideIcon; small: string; big: string; main?: boolean }) {
  const look = `flex min-h-16 items-center gap-3 rounded-[1.25rem] px-5 py-2.5 text-left max-[380px]:px-4 ${main ? 'bg-accent text-on-accent' : 'border border-line bg-card'}`
  const inside = (
    <>
      <Icon className="h-7 w-7 shrink-0" aria-hidden="true" />
      <span className="leading-tight">
        <span className="block text-[0.8125rem]">{small}</span>
        <span className="block text-[1.0625rem] font-semibold">{big}</span>
      </span>
    </>
  )
  if (href === null) {
    return (
      <span className={look}>
        {inside}
        <span className={`ml-auto rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${main ? 'bg-on-accent text-accent' : 'bg-wash'}`}>
          <span className="max-[380px]:sr-only">Coming </span>soon
        </span>
      </span>
    )
  }
  return (
    <a href={href} className={`${look} transition-transform hover:-translate-y-0.5 active:translate-y-0`}>
      {inside}
    </a>
  )
}

/** The strong colour goes to a store people can use now: Google Play once its link is there. */
export function StoreButtons() {
  const playIsOut = LINKS.googlePlay !== null
  return (
    <div className="grid w-full max-w-md gap-3">
      <StoreButton href={LINKS.googlePlay} Icon={Smartphone} small="For your Android phone" big="Google Play" main={playIsOut} />
      <StoreButton href={LINKS.microsoftStore} Icon={Laptop} small="For your Windows laptop" big="Microsoft Store" main={!playIsOut} />
    </div>
  )
}
