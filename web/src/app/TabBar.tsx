import { Ellipsis, Keyboard, Music2, Rocket, Touchpad, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { haptic } from '../lib/haptics.ts'
import { useUi, type TabId } from '../store/ui.ts'
import { springs } from '../ui/motion.ts'

const ITEMS: { id: TabId; label: string; short?: string; Icon: LucideIcon }[] = [
  { id: 'now', label: 'Now Playing', short: 'Playing', Icon: Music2 },
  { id: 'trackpad', label: 'Trackpad', Icon: Touchpad },
  { id: 'keys', label: 'Keys', Icon: Keyboard },
  { id: 'launch', label: 'Launch', Icon: Rocket },
  { id: 'more', label: 'More', Icon: Ellipsis },
]

export function TabBar() {
  const tab = useUi((s) => s.tab)
  const setTab = useUi((s) => s.setTab)
  return <NavBar items={ITEMS} active={tab} onPick={setTab} />
}

/**
 * The pill navigation: a white pill slides to the tab in use, and a press fills its pill from the
 * bottom (the PillNav look, made for touch). Also used by the Android app's Bluetooth mode.
 */
export function NavBar<T extends string>(props: {
  items: readonly { id: T; label: string; short?: string; Icon: LucideIcon }[]
  active: T
  onPick: (id: T) => void
}) {
  return (
    <nav
      aria-label="Main"
      className="z-20 mx-3 mb-1.5 pb-safe md:mx-auto md:w-full md:max-w-2xl land:order-first land:my-2 land:mr-0 land:ml-[max(0.5rem,env(safe-area-inset-left))] land:w-[5.5rem] land:max-w-none land:pb-0"
    >
      <ul className="glass flex gap-0.5 rounded-[23px] p-1 land:h-full land:flex-col land:rounded-[28px]">
        {props.items.map(({ id, label, short, Icon }) => (
          <li key={id} className={`flex min-w-0 land:flex-1 ${label.length > 8 ? 'flex-[1.3]' : 'flex-1'}`}>
            <Pill
              label={label}
              short={short}
              Icon={Icon}
              active={props.active === id}
              onPick={() => {
                props.onPick(id)
              }}
            />
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Pill(props: { label: string; short?: string | undefined; Icon: LucideIcon; active: boolean; onPick: () => void }) {
  const { label, Icon, active } = props
  const reduced = useReducedMotion() === true
  // Each press starts a new fill, so quick taps each get their own.
  const [presses, setPresses] = useState(0)
  const tone = active ? 'text-[var(--color-bg)]' : 'text-[var(--color-text-secondary)]'
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      aria-label={props.short === undefined ? undefined : label}
      className="relative isolate flex min-h-14 w-full flex-col items-center justify-center gap-[7px] overflow-hidden rounded-[19px] px-1 outline-none transition-transform duration-150 active:scale-[0.96] short:min-h-12 land:h-full land:min-h-11 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)]"
      onPointerDown={() => {
        if (!reduced) setPresses((n) => n + 1)
      }}
      onClick={() => {
        if (!active) haptic('tick')
        props.onPick()
      }}
    >
      {active && (
        <motion.span
          layoutId="nav-pill"
          transition={springs.snappy}
          aria-hidden="true"
          className="absolute inset-0 -z-10 rounded-[inherit] bg-[var(--color-text)] shadow-[0_6px_18px_-8px_rgb(0_0_0/0.55)]"
        />
      )}
      <AnimatePresence>
        {presses > 0 && !active && (
          <motion.span
            key={presses}
            aria-hidden="true"
            className="absolute top-full left-1/2 -z-10 aspect-square w-[220%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--color-surface-strong)]"
            initial={{ scale: 0, opacity: 1 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            onAnimationComplete={() => {
              setPresses(0)
            }}
          />
        )}
      </AnimatePresence>
      <Icon aria-hidden="true" className={`h-5 w-5 shrink-0 ${tone}`} strokeWidth={active ? 2.4 : 2} />
      {/* A shorter name where five full names can't fit side by side (narrow phones, upright). */}
      <span aria-hidden={props.short === undefined ? undefined : true} className={`trim-text max-w-full truncate text-[11px] font-semibold max-[379px]:text-[10.5px] leading-none tracking-[-0.01em] ${tone}`}>
        {props.short === undefined ? (
          label
        ) : (
          <>
            <span className="max-[379px]:hidden land:inline">{label}</span>
            <span className="hidden max-[379px]:inline land:hidden">{props.short}</span>
          </>
        )}
      </span>
    </button>
  )
}
