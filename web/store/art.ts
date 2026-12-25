/**
 * What the laptop shows in the Store pictures. All of it is drawn here, so no film, song or
 * brand of someone else's ends up in the listing.
 */

export interface Film {
  title: string
  sky: readonly [string, string, string]
  sun: string
  hills: readonly [string, string, string]
}

/** The three films from the website's demo, and three more for a full shelf. */
export const RIDGE: Film = { title: 'Evening Ridge', sky: ['#2b2a6b', '#c2578f', '#ffb36b'], sun: '#ffe2a8', hills: ['#7a3f86', '#4a2c6f', '#231a47'] }
export const FILMS: readonly Film[] = [
  RIDGE,
  { title: 'First Light', sky: ['#7db7e8', '#bfe0ef', '#fdf0cf'], sun: '#fffbe6', hills: ['#7fb0a0', '#4c8580', '#23504f'] },
  { title: 'Night Crossing', sky: ['#070a24', '#141c4d', '#33407f'], sun: '#e9edff', hills: ['#2a3470', '#1a2150', '#0c1030'] },
  { title: 'Red Desert', sky: ['#7a1f2b', '#d9603b', '#f7c65b'], sun: '#fff0c2', hills: ['#a63f2c', '#742a28', '#3f171f'] },
  { title: 'Green Valley', sky: ['#1f6f6b', '#7cc49a', '#e9f0b0'], sun: '#fbffe0', hills: ['#4f9a64', '#2f6e4d', '#173f33'] },
  { title: 'Winter Coast', sky: ['#4a6fa5', '#a9c4e4', '#f0e4ea'], sun: '#ffffff', hills: ['#8aa3c7', '#57729d', '#2c4166'] },
]

let ids = 0

function hills(color: string, base: number, rise: number): string {
  const t = base - rise
  const wave = (o: number) => `C${String(o + 60)} ${String(t)} ${String(o + 110)} ${String(t)} ${String(o + 160)} ${String(base)} S${String(o + 260)} ${String(base + rise * 0.6)} ${String(o + 320)} ${String(base)}`
  return `<path fill="${color}" d="M0 200 V${String(base)} ${wave(0)} V200 Z"/>`
}

/** A film's landscape, filling whatever box it is put in. */
export function landscape(film: Film): string {
  ids += 1
  const id = `sky${String(ids)}`
  const [a, b, c] = film.sky
  return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style="display:block" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><rect width="320" height="200" fill="url(#${id})"/><circle cx="206" cy="84" r="21" fill="${film.sun}"/>${hills(film.hills[0], 128, 34)}${hills(film.hills[1], 150, 30)}${hills(film.hills[2], 172, 26)}</svg>`
}

const page = (body: string, background: string) =>
  `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{width:1600px;height:900px;overflow:hidden;background:${background};font-family:Onest,sans-serif;position:relative}</style><body>${body}`

/** A film playing full screen. */
export const filmScreen = page(
  `<div style="position:absolute;inset:0">${landscape(RIDGE)}</div>
  <div style="position:absolute;left:64px;right:64px;bottom:56px;color:#fff">
    <div style="font-size:44px;font-weight:650;margin-bottom:28px">${RIDGE.title}</div>
    <div style="height:10px;border-radius:9px;background:rgb(255 255 255/.32)"><div style="width:38%;height:100%;border-radius:9px;background:#fff"></div></div>
  </div>`,
  '#231a47',
)

/** A shelf of films to pick from: what the phone shows live, and taps on. */
export const shelfScreen = page(
  `<div style="padding:54px 64px;color:#f2f4ff"><div style="font-size:46px;font-weight:700;margin-bottom:36px">Film night</div>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:34px 36px">${FILMS.map(
    (f) =>
      `<div><div style="height:270px;border-radius:22px;overflow:hidden">${landscape(f)}</div><div style="font-size:30px;font-weight:600;margin-top:14px">${f.title}</div></div>`,
  ).join('')}</div></div>`,
  '#0f1222',
)

/** The sentence typed on the phone, and the note it lands in. */
export const TYPED = 'Dinner at eight, bring the projector'
export const noteScreen = page(
  `<div style="position:absolute;inset:0;padding:100px 120px;color:#14182c">
    <div style="font-size:96px;font-weight:700;letter-spacing:-.03em;margin-bottom:52px">Saturday</div>
    <div style="font-size:62px;line-height:1.78;color:#5a607e">Tidy the living room<br>Charge the speaker<br>Pick up the snacks<br><span style="color:#14182c;font-weight:550">${TYPED}</span><span style="display:inline-block;width:6px;height:74px;margin-left:8px;vertical-align:-16px;background:#2b59f0"></span></div>
  </div>`,
  '#ffffff',
)

/** A slide in a talk. */
export const TALK = 'Where the river turns'
export const slideScreen = page(
  `<div style="position:absolute;inset:0;display:grid;grid-template-columns:1fr 1fr;color:#14182c">
    <div style="padding:0 60px 0 110px;align-self:center"><div style="font-size:116px;font-weight:700;line-height:1.02;letter-spacing:-.035em">${TALK}</div><div style="font-size:42px;line-height:1.45;margin-top:44px;color:#3b415e">Forty years of one valley, seen from the same hill</div></div>
    <div>${landscape(FILMS[4] ?? RIDGE)}</div>
  </div>`,
  '#fbfaf5',
)
