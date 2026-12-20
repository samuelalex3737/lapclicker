/**
 * The product, working: drag on the phone and the pointer moves on the laptop; tap to click;
 * play, change the film, change the volume. Nothing leaves the page.
 */
import { Pause, Play, SkipForward, Volume1, Volume2, VolumeX } from 'lucide-react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'

const FILMS = [
  { title: 'Evening ridge', sky: ['#2b2a6b', '#c2578f', '#ffb36b'], sun: '#ffe2a8', hills: ['#7a3f86', '#4a2c6f', '#231a47'] },
  { title: 'First light', sky: ['#7db7e8', '#bfe0ef', '#fdf0cf'], sun: '#fffbe6', hills: ['#7fb0a0', '#4c8580', '#23504f'] },
  { title: 'Night crossing', sky: ['#070a24', '#141c4d', '#33407f'], sun: '#e9edff', hills: ['#2a3470', '#1a2150', '#0c1030'] },
] as const

/** Where the pointer rests and where the film's play button is, as fractions of the laptop screen. */
const START = { x: 0.2, y: 0.24 }
const PLAY_SPOT = { x: 0.5, y: 0.5 }
const PLAY_REACH = { x: 0.07, y: 0.12 }
const TAP_PX = 8

/** The opening show: a drag and a tap, a short rest, then the volume up and back down. */
const DRAG_MS = 1500
const PAUSE_MS = 500
const VOLUME_MS = 2400
const SHOW_VOLUME = { from: 40, loud: 85, end: 60 }

interface Point {
  x: number
  y: number
}

const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v))
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

/** Two copies side by side, so drifting by half its width loops without a seam. */
function Hills({ color, base, rise, className }: { color: string; base: number; rise: number; className: string }) {
  const t = base - rise
  const wave = (o: number) => `C${String(o + 60)} ${String(t)} ${String(o + 110)} ${String(t)} ${String(o + 160)} ${String(base)} S${String(o + 260)} ${String(base + rise * 0.6)} ${String(o + 320)} ${String(base)}`
  return <path className={className} fill={color} d={`M0 200 V${String(base)} ${wave(0)} ${wave(320)} V200 Z`} />
}

function Film({ index, playing }: { index: number; playing: boolean }) {
  const film = FILMS[index] ?? FILMS[0]
  return (
    <div className="film absolute inset-0 overflow-hidden" data-playing={playing}>
      <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={`sky-${String(index)}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={film.sky[0]} />
            <stop offset="0.6" stopColor={film.sky[1]} />
            <stop offset="1" stopColor={film.sky[2]} />
          </linearGradient>
        </defs>
        <rect width="320" height="200" fill={`url(#sky-${String(index)})`} />
        <circle cx="178" cy="92" r="22" fill={film.sun} />
        <Hills color={film.hills[0]} base={128} rise={34} className="drift-slow" />
        <Hills color={film.hills[1]} base={150} rise={30} className="drift-slow" />
        <Hills color={film.hills[2]} base={172} rise={26} className="drift" />
      </svg>
    </div>
  )
}

export function Demo() {
  const [pointer, setPointer] = useState<Point>(START)
  const [playing, setPlaying] = useState(false)
  const [film, setFilm] = useState(0)
  const [volume, setVolume] = useState(SHOW_VOLUME.from)
  const [showVolume, setShowVolume] = useState(false)
  const [progress, setProgress] = useState(0.12)
  const [click, setClick] = useState(0)
  const [finger, setFinger] = useState<Point | null>(null)
  const [onVolume, setOnVolume] = useState(false)
  const [touched, setTouched] = useState(false)
  const phone = useRef<HTMLDivElement>(null)
  const inView = useInView(phone, { once: true, amount: 0.6 })
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null)
  const at = useRef<Point>(START)
  const reduced = useReducedMotion() === true

  const move = useCallback((p: Point) => {
    at.current = { x: clamp(p.x), y: clamp(p.y) }
    setPointer(at.current)
  }, [])

  const press = useCallback(() => {
    setClick((n) => n + 1)
    const { x, y } = at.current
    if (Math.abs(x - PLAY_SPOT.x) < PLAY_REACH.x && Math.abs(y - PLAY_SPOT.y) < PLAY_REACH.y) setPlaying((p) => !p)
  }, [])

  /** Someone is trying it themselves: the opening show stops where it is. */
  const takeOver = () => {
    setTouched(true)
    setFinger(null)
    setOnVolume(false)
  }

  const changeVolume = useCallback((v: number) => {
    setVolume(v)
    setShowVolume(true)
  }, [])

  // Once, when the phone is in view, a finger shows how it works: it drags and the pointer
  // follows, a tap starts the film, then it turns the volume up and down.
  useEffect(() => {
    if (touched || reduced || !inView) return
    let frame = 0
    let tapped = false
    const begin = performance.now() + 900
    const step = (now: number) => {
      const pad = clamp((now - begin) / DRAG_MS)
      const sound = clamp((now - begin - DRAG_MS - PAUSE_MS) / VOLUME_MS)
      if (now >= begin && !tapped) {
        const e = ease(pad)
        setFinger({ x: 0.28 + 0.42 * e, y: 0.3 + 0.36 * e })
        move({ x: START.x + (PLAY_SPOT.x - START.x) * e, y: START.y + (PLAY_SPOT.y - START.y) * e })
      }
      if (pad === 1 && !tapped) {
        tapped = true
        press()
        setFinger(null)
      }
      if (sound > 0) {
        setOnVolume(true)
        const { from, loud, end } = SHOW_VOLUME
        changeVolume(Math.round(sound < 0.5 ? from + (loud - from) * ease(sound * 2) : loud + (end - loud) * ease(sound * 2 - 1)))
      }
      if (sound < 1) {
        frame = requestAnimationFrame(step)
        return
      }
      setTouched(true)
      setOnVolume(false)
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [touched, reduced, inView, move, press, changeVolume])

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => {
      setProgress((p) => (p >= 1 ? 0 : p + 0.004))
    }, 200)
    return () => {
      clearInterval(timer)
    }
  }, [playing])

  useEffect(() => {
    if (!showVolume) return
    const timer = setTimeout(() => {
      setShowVolume(false)
    }, 1400)
    return () => {
      clearTimeout(timer)
    }
  }, [showVolume, volume])

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    takeOver()
    drag.current = { x: e.clientX, y: e.clientY, moved: 0 }
    showFinger(e)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d === null) return
    const box = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    drag.current = { x: e.clientX, y: e.clientY, moved: d.moved + Math.hypot(dx, dy) }
    move({ x: at.current.x + (dx / box.width) * 0.95, y: at.current.y + (dy / box.height) * 0.95 })
    showFinger(e)
  }
  const onUp = () => {
    if (drag.current !== null && drag.current.moved < TAP_PX) press()
    drag.current = null
    setFinger(null)
  }
  const showFinger = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setFinger({ x: clamp((e.clientX - box.left) / box.width), y: clamp((e.clientY - box.top) / box.height) })
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, Point> = {
      ArrowLeft: { x: -0.06, y: 0 },
      ArrowRight: { x: 0.06, y: 0 },
      ArrowUp: { x: 0, y: -0.08 },
      ArrowDown: { x: 0, y: 0.08 },
    }
    const by = steps[e.key]
    if (by === undefined && e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    takeOver()
    if (by !== undefined) move({ x: at.current.x + by.x, y: at.current.y + by.y })
    else press()
  }
  const togglePlay = () => {
    takeOver()
    setPlaying((p) => !p)
  }

  const VolumeIcon = volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2
  const percent = (v: number) => `${String(v * 100)}%`

  return (
    <div className="demo relative w-full">
      {/* ------------------------------------------------------------ the laptop */}
      <div className="w-full sm:w-[90%]">
        <div className="rounded-[2.6cqw] rounded-b-[0.8cqw] bg-[var(--device)] p-[1.5cqw] shadow-[0_30px_60px_-30px_rgb(20_20_60/0.55)]">
          <div data-testid="laptop-screen" className="relative aspect-[16/10] overflow-hidden rounded-[1.3cqw] bg-black text-white">
            <AnimatePresence initial={false}>
              <motion.div key={film} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
                <Film index={film} playing={playing} />
              </motion.div>
            </AnimatePresence>
            <p className="absolute top-[2.6cqw] left-[3cqw] text-[max(0.75rem,2.5cqw)] font-semibold [text-shadow:0_1px_6px_rgb(0_0_0/0.5)]">
              {FILMS[film]?.title}
            </p>
            <span
              aria-hidden="true"
              data-testid="film-button"
              className={`absolute top-1/2 left-1/2 flex aspect-square w-[11cqw] -translate-1/2 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm transition-opacity duration-300 ${playing ? 'opacity-0' : 'opacity-100'}`}
            >
              <Play className="h-1/2 w-1/2 translate-x-[8%] fill-white" />
            </span>
            <div className="absolute inset-x-[3cqw] bottom-[3cqw] h-[0.9cqw] min-h-[3px] overflow-hidden rounded-full bg-white/30">
              <div className="h-full rounded-full bg-white" style={{ width: percent(progress) }} />
            </div>
            <AnimatePresence>
              {showVolume && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="absolute bottom-[7cqw] left-1/2 flex w-[34cqw] -translate-x-1/2 items-center gap-[1.5cqw] rounded-full bg-black/70 px-[2cqw] py-[1.4cqw]"
                >
                  <VolumeIcon className="h-[3.2cqw] w-[3.2cqw] shrink-0" aria-hidden="true" />
                  <span className="h-[0.9cqw] flex-1 overflow-hidden rounded-full bg-white/30">
                    <span className="block h-full bg-white" style={{ width: `${String(volume)}%` }} />
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
            {/* The pointer's tip is its position. */}
            <div data-testid="pointer" aria-hidden="true" className="absolute" style={{ left: percent(pointer.x), top: percent(pointer.y) }}>
              {click > 0 && (
                <motion.span
                  key={click}
                  className="absolute -top-[2.6cqw] -left-[2.6cqw] h-[5.2cqw] w-[5.2cqw] rounded-full border-2 border-white"
                  initial={{ scale: 0.2, opacity: 0.9 }}
                  animate={{ scale: 1.2, opacity: 0 }}
                  transition={{ duration: 0.5 }}
                />
              )}
              <svg viewBox="0 0 13 20" className="relative w-[max(13px,2.6cqw)] drop-shadow-[0_1px_2px_rgb(0_0_0/0.5)]">
                <path d="M0.7 0.9 V16.2 L4.4 12.8 L7 18.9 L9.6 17.8 L7.1 11.9 H12.2 Z" fill="#fff" stroke="#111" strokeWidth="1" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        </div>
        <div className="relative -mx-[2.5%] h-[2.2cqw] rounded-b-[2cqw] bg-[var(--device-edge)]">
          <div className="mx-auto h-[0.8cqw] w-[14%] rounded-b-full bg-[var(--device)]" />
        </div>
      </div>

      {/* ------------------------------------------------------------ the phone */}
      <div ref={phone} className="relative mx-auto -mt-[9cqw] w-[min(15.5rem,72%)] rounded-[2.25rem] bg-[var(--device-edge)] p-1.5 shadow-[0_30px_50px_-20px_rgb(20_20_60/0.6)] sm:absolute sm:right-0 sm:-bottom-[12cqw] sm:mt-0 sm:w-[clamp(11.5rem,33cqw,13.5rem)]">
        <div className="flex flex-col gap-2 rounded-[1.9rem] bg-[#0d0e1c] p-3 text-white">
          <div
            role="application"
            tabIndex={0}
            aria-label="Try the trackpad: drag, or use the arrow keys, to move the laptop's pointer. Tap or press Enter to click."
            data-testid="trackpad"
            className="relative aspect-[10/9] cursor-grab touch-none overflow-hidden rounded-[1.25rem] bg-white/[0.07] ring-1 ring-white/10 select-none ring-inset active:cursor-grabbing sm:aspect-[10/10.5]"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onKeyDown={onKey}
          >
            <p className={`pointer-events-none absolute inset-x-3 bottom-3 text-center text-[0.8125rem] leading-snug text-balance text-white/75 transition-opacity ${finger === null ? 'opacity-100' : 'opacity-0'}`}>
              Drag here. Tap to click.
            </p>
            {finger !== null && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute h-11 w-11 -translate-1/2 rounded-full bg-white/25 ring-2 ring-white/60"
                style={{ left: percent(finger.x), top: percent(finger.y) }}
              />
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              aria-label={playing ? 'Pause the film' : 'Play the film'}
              className="flex h-12 flex-1 cursor-pointer items-center justify-center rounded-2xl bg-white text-[#0d0e1c] transition-transform active:scale-95"
              onClick={togglePlay}
            >
              {playing ? <Pause className="h-6 w-6 fill-current" aria-hidden="true" /> : <Play className="h-6 w-6 fill-current" aria-hidden="true" />}
            </button>
            <button
              type="button"
              aria-label="Next film"
              className="flex h-12 flex-1 cursor-pointer items-center justify-center rounded-2xl bg-white/10 transition-transform hover:bg-white/15 active:scale-95"
              onClick={() => {
                takeOver()
                setFilm((f) => (f + 1) % FILMS.length)
                setProgress(0)
                setPlaying(true)
              }}
            >
              <SkipForward className="h-5 w-5 fill-current" aria-hidden="true" />
            </button>
          </div>
          <div className="flex items-center gap-2 px-1">
            <VolumeIcon className="h-5 w-5 shrink-0 text-white/80" aria-hidden="true" />
            <div className="relative flex-1">
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                aria-label="Laptop volume"
                className="volume block"
                style={{ '--level': `${String(volume)}%` } as CSSProperties}
                onPointerDown={takeOver}
                onChange={(e) => {
                  takeOver()
                  changeVolume(Number(e.target.value))
                }}
              />
              {/* The knob is 22px wide, so its middle travels the width less 22px. */}
              {onVolume && (
                <span
                  aria-hidden="true"
                  data-testid="volume-finger"
                  className="pointer-events-none absolute top-1/2 h-11 w-11 -translate-1/2 rounded-full bg-white/25 ring-2 ring-white/60"
                  style={{ left: `calc(11px + (100% - 22px) * ${String(volume / 100)})` }}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
