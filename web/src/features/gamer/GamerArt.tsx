import { useId } from 'react'

/** A small picture of gamer mode: a phone held sideways with its stick, look pad and buttons. */
export function GamerArt({ className = '' }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 320 150" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b6cff" />
          <stop offset="1" stopColor="#a855f7" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="314" height="144" rx="26" fill="#0b0b12" stroke={`url(#${id})`} strokeWidth="5" />
      <circle cx="72" cy="84" r="40" fill="#1a1b26" stroke="#3b3d52" strokeWidth="1.5" />
      <circle cx="83" cy="72" r="17" fill="#f5f5f7" />
      {[150, 188, 226, 264].map((x) => (
        <rect key={x} x={x} y="18" width="32" height="16" rx="8" fill="#23242f" />
      ))}
      <g fill="none" stroke="#6f73a8" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 6">
        <path d="M138 104 C154 70 176 66 196 76" />
      </g>
      <circle cx="222" cy="78" r="15" fill="#23242f" />
      <g fill="none" stroke="#f5f5f7" strokeWidth="2" strokeLinecap="round">
        <circle cx="222" cy="78" r="6.5" />
        <path d="M222 68.5v4M222 83.5v4M212.5 78h4M227.5 78h4" />
      </g>
      <circle cx="222" cy="117" r="15" fill="#23242f" />
      <circle cx="270" cy="62" r="15" fill="#23242f" />
      <circle cx="270" cy="107" r="25" fill={`url(#${id})`} />
    </svg>
  )
}
