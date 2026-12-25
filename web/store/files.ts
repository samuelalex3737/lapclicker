import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** The app's screens as photographed, and the finished pictures. Both are git-ignored. */
export const SCREENS = at('./out/screens')
export const PICTURES = at('./out')

export const LOGO_FILE = at('../public/icons/icon-512.png')

export const uri = (path: string, type = 'image/png') => `data:${type};base64,${readFileSync(path).toString('base64')}`

/** The website's typeface, so the listing and the website look like one thing. */
export const font = () =>
  `@font-face{font-family:Onest;font-weight:100 900;src:url(${uri(at('../../site/node_modules/@fontsource-variable/onest/files/onest-latin-wght-normal.woff2'), 'font/woff2')})}`
