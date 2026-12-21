// Written by scripts/make_icons.py. Change the logo there, not here.
export const LOGO = {
  night: ['#171a2b', '#0a0b14'],
  blue: ['#5ad1ff', '#3b6bff'],
  ink: { x1: 19.2, y1: 13, x2: 79.2, y2: 88 },
  corner: 22.5,
  rim: 0.11,
  ring: { cx: 46.2, cy: 40 },
  rings: [
    { r: 13, width: 6.5, opacity: 1 },
    { r: 27, width: 6, opacity: 0.55 },
  ],
  arrow: 'M50.2 44 L50.2 80.04 L59.1 71.98 L65.46 86.82 L72.67 83.64 L66.52 69.44 L78.4 69.44 Z',
  arrowRound: 5.3,
  arrowGap: 15.9,
} as const
