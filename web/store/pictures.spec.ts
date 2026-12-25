/**
 * Draws the eight Microsoft Store pictures from the photographed screens. Microsoft may lay text over
 * the bottom third, so every headline stays above it.
 */
import { expect, test } from '@playwright/test'
import { LOGO } from '../src/ui/logoMark.ts'
import { landscape, RIDGE } from './art.ts'
import { font, LOGO_FILE, PICTURES, SCREENS, uri } from './files.ts'

/** Drawn at 1920 x 1080 and saved at twice that, the largest size the Store takes. */
const SIZE = { width: 1920, height: 1080 }

const BLUE = '#2b59f0'
const NIGHT = '#0b0d1b'

const screen = (name: string) => uri(`${SCREENS}/${name}.png`)

interface Spot {
  x: number
  y: number
}

/** The logo's two rings, grown: a tap on the phone travelling out across the picture. */
const ripple = ({ x, y }: Spot, color: string, strength = 1) =>
  `<svg class="ripple" viewBox="0 0 1920 1080">${[
    [250, 58, 0.2],
    [470, 58, 0.13],
    [710, 58, 0.08],
    [970, 58, 0.045],
  ]
    .map(([r, w, o]) => `<circle cx="${String(x)}" cy="${String(y)}" r="${String(r)}" fill="none" stroke="${color}" stroke-width="${String(w)}" opacity="${String((o ?? 0) * strength)}"/>`)
    .join('')}</svg>`

/** Where a finger is touching. */
const touch = (x: number, y: number, light = false) =>
  `<div class="touch${light ? ' on-light' : ''}" style="left:${String(x)}%;top:${String(y)}%"></div>`

const pointer = (x: number, y: number) =>
  `<svg class="pointer" style="left:${String(x)}%;top:${String(y)}%" viewBox="47 40 36 50"><path d="${LOGO.arrow}" fill="#fff" stroke="#0b0d1b" stroke-width="3.4" stroke-linejoin="round" paint-order="stroke"/></svg>`

const STATUS = `<svg viewBox="0 0 62 16" width="62" height="16" fill="currentColor"><path d="M10 3.2c3 0 5.7 1.2 7.7 3.1l-1.7 1.8A8.8 8.8 0 0 0 10 5.7c-2.3 0-4.4.9-6 2.4L2.3 6.3A11.2 11.2 0 0 1 10 3.2Zm0 4.7c1.7 0 3.3.7 4.4 1.8l-1.7 1.8a3.9 3.9 0 0 0-5.4 0L5.6 9.7A6.3 6.3 0 0 1 10 7.9Zm0 4.3 1.3 1.3L10 14.9l-1.3-1.4Z"/><rect x="32.7" y="2.7" width="23.6" height="11.6" rx="3.6" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".55"/><rect x="34.8" y="4.8" width="16" height="7.4" rx="1.9"/><path d="M58 6.4v4.2c.9-.3 1.5-1.1 1.5-2.1S58.9 6.7 58 6.4Z" opacity=".55"/></svg>`

/** A phone `width` wide around one of the app's screens (390 x 844). */
const phone = (name: string, at: { left: number; top: number; width: number }, inside = '', light = false) =>
  `<div class="phone${light ? ' light' : ''}" style="left:${String(at.left)}px;top:${String(at.top)}px;--u:${String(at.width / 390)}px"><div class="glass"><img src="${screen(name)}"><div class="bar"><span>20:14</span>${STATUS}</div><i class="lens"></i>${inside}</div></div>`

/** The same phone held sideways (844 x 390), with a game's full screen: no clock, no battery. */
const sideways = (name: string, at: { left: number; top: number; width: number }) =>
  `<div class="phone wide" style="left:${String(at.left)}px;top:${String(at.top)}px;--u:${String(at.width / 844)}px"><div class="glass"><img src="${screen(name)}"><i class="lens"></i></div></div>`

/** A laptop whose 16:9 screen is `width` wide. */
const laptop = (name: string, at: { left: number; top: number; width: number }, inside = '') =>
  `<div class="laptop" style="left:${String(at.left)}px;top:${String(at.top)}px;--w:${String(at.width)}px"><div class="lid"><div class="glass"><img src="${screen(name)}">${inside}</div></div><div class="deck"></div></div>`

const words = (title: string, text: string, at: { left: number; top: number; width: number }, size = 104) =>
  `<div class="words" style="left:${String(at.left)}px;top:${String(at.top)}px;width:${String(at.width)}px"><h1 style="font-size:${String(size)}px">${title}</h1><p>${text}</p></div>`

const CSS = `
*{box-sizing:border-box;margin:0}
body{width:1920px;height:1080px;overflow:hidden;position:relative;font-family:Onest,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}
body>*{position:absolute}
.fill,.ripple{inset:0;width:100%;height:100%}
.words h1{text-wrap:balance;font-weight:700;line-height:1.02;letter-spacing:-.035em}
.words p{font-size:36px;line-height:1.42;margin-top:34px;font-weight:450;color:var(--soft);text-wrap:pretty}
.phone{width:calc(390*var(--u));height:calc(844*var(--u));border-radius:calc(56*var(--u));background:#05060b;box-shadow:0 0 0 calc(9*var(--u)) #05060b,0 0 0 calc(11.5*var(--u)) #4a5078,0 calc(26*var(--u)) calc(60*var(--u)) rgb(4 6 20/.42)}
.phone.light{box-shadow:0 0 0 calc(9*var(--u)) #14172a,0 0 0 calc(11.5*var(--u)) #666c93,0 calc(26*var(--u)) calc(60*var(--u)) rgb(28 38 92/.30)}
.phone.wide{width:calc(844*var(--u));height:calc(390*var(--u))}
.wide .lens{left:calc(15*var(--u));top:50%;margin:calc(-7.5*var(--u)) 0 0}
.glass{position:relative;overflow:hidden;width:100%;height:100%}
.phone .glass{border-radius:calc(48*var(--u))}
.glass img{display:block;width:100%;height:100%}
.bar{position:absolute;left:0;top:0;width:390px;height:44px;padding:4px 24px 0 34px;display:flex;align-items:center;justify-content:space-between;font-size:15.5px;font-weight:600;transform-origin:0 0;scale:calc(var(--u)/1px)}
.light .bar{color:#14172a}
.lens{position:absolute;left:50%;top:calc(15*var(--u));width:calc(15*var(--u));height:calc(15*var(--u));margin-left:calc(-7.5*var(--u));border-radius:50%;background:#000;box-shadow:inset 0 0 0 calc(2*var(--u)) #171a2b}
.touch{position:absolute;width:calc(34*var(--u));height:calc(34*var(--u));margin:calc(-17*var(--u));border-radius:50%;background:rgb(255 255 255/.34);box-shadow:0 0 0 calc(2.5*var(--u)) #fff,0 0 0 calc(12*var(--u)) rgb(110 175 255/.38),0 calc(4*var(--u)) calc(16*var(--u)) calc(10*var(--u)) rgb(4 6 20/.28)}
.touch.on-light{background:rgb(43 89 240/.30);box-shadow:0 0 0 calc(2.5*var(--u)) #2b59f0,0 0 0 calc(12*var(--u)) rgb(43 89 240/.18)}
.laptop{width:calc(var(--w)*1.030);--b:calc(var(--w)*.015)}
.lid{padding:var(--b) var(--b) calc(var(--b)*1.3);border-radius:calc(var(--w)*.024) calc(var(--w)*.024) 0 0;background:#0a0c18;box-shadow:0 0 0 2px #4a5078,0 calc(var(--w)*.03) calc(var(--w)*.07) rgb(4 6 20/.40)}
.lid .glass{aspect-ratio:16/9;height:auto;border-radius:calc(var(--w)*.010)}
.deck{position:relative;height:calc(var(--w)*.026);margin:0 calc(var(--w)*-.045);border-radius:0 0 calc(var(--w)*.03) calc(var(--w)*.03);background:linear-gradient(#777ea8,#3f456b)}
.deck::after{content:"";position:absolute;left:43%;right:43%;top:0;height:34%;border-radius:0 0 12px 12px;background:#2c3152}
.pointer{position:absolute;width:5%;overflow:visible;filter:drop-shadow(0 4px 8px rgb(0 0 0/.35))}
.brand{display:flex;align-items:center;gap:20px;font-size:40px;font-weight:650;letter-spacing:-.02em}
.brand img{width:76px;height:76px}
`

const logo = () => uri(LOGO_FILE)
const brand = (left: number, top: number, text = 'LapClicker') =>
  `<div class="brand" style="left:${String(left)}px;top:${String(top)}px"><img src="${logo()}">${text}</div>`

const PICTURE = {
  '1-from-the-sofa': {
    background: BLUE,
    soft: '#dfe7ff',
    body: () =>
      ripple({ x: 1602, y: 575 }, '#fff') +
      brand(112, 150) +
      words('Your laptop, from the sofa', 'Your phone becomes its trackpad, keyboard and remote.', { left: 112, top: 312, width: 690 }, 100) +
      laptop('laptop-film', { left: 850, top: 236, width: 860 }, pointer(38, 40)) +
      phone('phone-trackpad', { left: 1450, top: 290, width: 330 }, touch(46, 40)),
  },
  '2-live-screen': {
    background: NIGHT,
    soft: '#aeb6d8',
    body: () =>
      ripple({ x: 1432, y: 400 }, '#4f8cff', 1.1) +
      words('See the screen, tap what you want', 'Your laptop&rsquo;s screen, live on your phone.<br>Tap a spot and it clicks there.', { left: 112, top: 190, width: 940 }) +
      phone('phone-screen', { left: 1172, top: 84, width: 520 }, touch(50, 28.6)),
  },
  '3-play-and-pause': {
    background: '#231a47',
    soft: '#f8ebf4',
    body: () =>
      `<div class="fill">${landscape(RIDGE)}</div>` +
      words('Pause it without getting up', 'Play, skip, jump ahead or turn it down,<br>whatever is playing.', { left: 112, top: 150, width: 880 }) +
      phone('phone-media', { left: 1290, top: 64, width: 440 }),
  },
  '4-typing': {
    background: '#dfe6ff',
    soft: '#454c70',
    ink: '#11152b',
    body: () =>
      ripple({ x: 1549, y: 275 }, '#2b59f0', 0.9) +
      words('Your phone is the keyboard', 'Every word shows up on the laptop as you write it.', { left: 112, top: 98, width: 1190 }, 88) +
      laptop('laptop-note', { left: 146, top: 416, width: 980 }) +
      phone('phone-keys', { left: 1330, top: 64, width: 440 }, '', true),
  },
  '5-one-tap': {
    background: BLUE,
    soft: '#dfe7ff',
    body: () =>
      ripple({ x: 1746, y: 387 }, '#fff') +
      words('One tap for movie night', 'Open your sites and apps from the phone, or run a scene that also sets the volume and the brightness.', { left: 112, top: 190, width: 680 }) +
      phone('phone-launch', { left: 850, top: 300, width: 460 }) +
      phone('phone-scenes', { left: 1376, top: 132, width: 460 }, touch(80.5, 25.6)),
  },
  '6-slides': {
    background: '#12332c',
    soft: '#c4dfd2',
    body: () =>
      ripple({ x: 1550, y: 510 }, '#8fe0b4', 0.8) +
      words('Walk while you present', 'Next, back and a blank screen in your hand, plus a talk timer.', { left: 112, top: 92, width: 1190 }) +
      laptop('laptop-slide', { left: 146, top: 416, width: 980 }) +
      phone('phone-slides', { left: 1330, top: 64, width: 440 }, touch(50, 49, true)),
  },
  '7-gamepad': {
    background: '#ff6a45',
    soft: '#4a1420',
    ink: '#1f0a14',
    body: () =>
      ripple({ x: 1689, y: 938 }, '#fff', 1.3) +
      words('Your phone is the gamepad', 'Move, aim and shoot with your thumbs. In the LapClicker app for Android, coming soon.', { left: 112, top: 150, width: 640 }) +
      laptop('laptop-arena', { left: 850, top: 84, width: 940 }) +
      sideways('phone-gamer', { left: 880, top: 598, width: 880 }),
  },
  '8-scan-to-start': {
    background: BLUE,
    soft: '#dfe7ff',
    body: () =>
      ripple({ x: 974, y: 464 }, '#fff') +
      words('Scan the code to connect', 'It opens in your phone&rsquo;s browser, on the same Wi-Fi as the laptop. No account needed.', { left: 112, top: 150, width: 600 }) +
      brand(112, 868, 'lapclicker.vercel.app') +
      laptop('laptop-code', { left: 790, top: 214, width: 940 }) +
      phone('phone-trackpad', { left: 1530, top: 330, width: 290 }),
  },
} as const

for (const [name, picture] of Object.entries(PICTURE)) {
  test(name, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 2 })
    const page = await ctx.newPage()
    const ink = 'ink' in picture ? picture.ink : '#fff'
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>${font()}${CSS}body{background:${picture.background};color:${ink};--soft:${picture.soft}}</style><body>${picture.body()}`)
    await page.evaluate(() => document.fonts.ready)
    // Headlines and their text stay clear of the bottom third and inside the picture.
    const box = await page.locator('.words').boundingBox()
    if (box === null) throw new Error('no words')
    expect(box.y + box.height).toBeLessThanOrEqual((SIZE.height * 2) / 3)
    await page.screenshot({ path: `${PICTURES}/${name}.png` })
    await ctx.close()
  })
}
