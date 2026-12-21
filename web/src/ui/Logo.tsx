import { useId } from 'react'
import { LOGO } from './logoMark.ts'

/** The LapClicker mark. Its numbers come from scripts/make_icons.py, which also draws the app icons. */
export function Logo({ size = 48 }: { size?: number }) {
  const id = useId()
  const blue = `url(#${id}-blue)`
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="LapClicker">
      <defs>
        <linearGradient id={`${id}-night`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={LOGO.night[0]} />
          <stop offset="1" stopColor={LOGO.night[1]} />
        </linearGradient>
        <linearGradient id={`${id}-blue`} gradientUnits="userSpaceOnUse" {...LOGO.ink}>
          <stop stopColor={LOGO.blue[0]} />
          <stop offset="1" stopColor={LOGO.blue[1]} />
        </linearGradient>
        <mask id={`${id}-gap`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <rect width="100" height="100" fill="#fff" />
          <path d={LOGO.arrow} stroke="#000" strokeWidth={LOGO.arrowGap} strokeLinejoin="round" />
        </mask>
      </defs>
      <rect width="100" height="100" rx={LOGO.corner} fill={`url(#${id}-night)`} />
      <rect
        x=".75"
        y=".75"
        width="98.5"
        height="98.5"
        rx={LOGO.corner - 0.75}
        fill="none"
        stroke="#fff"
        strokeOpacity={LOGO.rim}
        strokeWidth="1.5"
      />
      <g mask={`url(#${id}-gap)`} fill="none" stroke={blue}>
        {LOGO.rings.map((ring) => (
          <circle key={ring.r} {...LOGO.ring} r={ring.r} strokeWidth={ring.width} opacity={ring.opacity} />
        ))}
      </g>
      <path d={LOGO.arrow} fill={blue} stroke={blue} strokeWidth={LOGO.arrowRound} strokeLinejoin="round" />
    </svg>
  )
}
