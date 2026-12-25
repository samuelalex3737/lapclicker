/**
 * A shooter of our own for the gamer mode picture: an arena at sunset, a training robot taking a hit,
 * seen from behind the player's blaster. Real games' art belongs to their makers, so none is used.
 */

const poly = (points: string, fill: string, extra = '') => `<polygon points="${points}" fill="${fill}" ${extra}/>`

const BACKDROP = `
<rect width="1600" height="900" fill="url(#dusk)"/>
<circle cx="1010" cy="300" r="92" fill="#fff0c4"/>
<circle cx="1010" cy="300" r="150" fill="#fff0c4" opacity=".18"/>
${poly('560,430 560,250 620,250 620,205 676,205 676,300 740,300 740,430', '#c9617a')}
${poly('740,430 740,330 806,330 806,268 850,240 894,268 894,360 960,360 960,430', '#b9557a')}
${poly('960,430 960,310 1040,310 1040,430', '#c9617a')}
${poly('0,900 0,640 560,430 1040,430 1600,640 1600,900', 'url(#floor)')}
${[0, 1, 2, 3, 4, 5, 6].map((i) => `<line x1="${String(800 + (i - 3) * 80)}" y1="430" x2="${String(800 + (i - 3) * 560)}" y2="900" stroke="#7c3558" stroke-width="4" opacity=".45"/>`).join('')}
${[458, 500, 566, 672].map((y) => `<line x1="0" y1="${String(y)}" x2="1600" y2="${String(y)}" stroke="#7c3558" stroke-width="4" opacity=".4"/>`).join('')}
${poly('0,0 0,760 380,528 380,150', '#6b2f63')}
${poly('380,150 380,528 560,430 560,232', '#8d3f6c')}
${poly('0,0 380,150 560,232 560,214 380,122 90,0', '#f7a06a')}
${poly('90,706 90,420 200,392 200,638', '#3d1c47')}
${poly('250,608 250,378 330,360 330,558', '#3d1c47')}
${poly('420,506 420,344 480,336 480,474', '#54264f')}
${poly('90,408 200,380 200,392 90,420', '#5ad1ff')}
${poly('250,366 330,348 330,360 250,378', '#5ad1ff')}
${poly('1600,0 1600,760 1220,528 1220,150', '#a94c69')}
${poly('1220,150 1220,528 1040,430 1040,232', '#cf6a6c')}
${poly('1600,0 1220,150 1040,232 1040,214 1220,122 1510,0', '#ffc587')}
${poly('1290,236 1510,150 1510,300 1290,346', '#5b2a5c')}
${poly('1310,250 1490,180 1490,288 1310,330', '#5ad1ff', 'opacity=".9"')}
${poly('1354,308 1354,262 1400,268', '#5b2a5c')}
${poly('1080,540 1080,430 1210,444 1210,592', '#7a3560')}
${poly('1080,430 1130,414 1262,426 1210,444', '#f29a6b')}
${poly('1210,444 1262,426 1262,560 1210,592', '#54264f')}
${poly('1096,456 1194,466 1194,560 1096,524', '#93456a')}
${poly('470,560 470,470 600,470 600,560', '#7a3560')}
${poly('470,470 500,450 622,450 600,470', '#f29a6b')}
${poly('600,470 622,450 622,532 600,560', '#54264f')}
`

/** The training robot, hit on the shoulder plate. */
const ROBOT = `
<ellipse cx="808" cy="640" rx="128" ry="18" fill="#3d1c47" opacity=".5"/>
<g stroke-linejoin="round">
${poly('756,520 796,520 790,600 800,636 742,636 750,600', '#26304f')}
${poly('816,520 856,520 866,600 880,636 822,636 822,600', '#1d2540')}
${poly('748,560 794,560 792,596 750,596', '#e8edff')}
${poly('820,560 860,560 866,596 822,596', '#c8d2f5')}
${poly('738,380 874,380 860,480 846,528 766,528 752,480', '#e8edff')}
${poly('806,380 874,380 860,480 846,528 806,528', '#c8d2f5')}
${poly('770,404 842,404 832,452 780,452', '#26304f')}
<circle cx="806" cy="428" r="15" fill="#ff5a4d"/><circle cx="806" cy="428" r="7" fill="#ffd9c9"/>
${poly('714,372 752,372 752,428 706,428', '#ff6a4d')}
${poly('860,372 898,372 906,428 860,428', '#e0503c')}
${poly('706,434 744,434 736,500 708,510 690,492', '#26304f')}
${poly('868,434 906,434 936,470 900,500 868,476', '#1d2540')}
${poly('900,452 1010,462 1010,482 900,494', '#26304f')}
${poly('1010,466 1036,466 1036,478 1010,478', '#ff6a4d')}
<rect x="766" y="296" width="80" height="74" rx="22" fill="#e8edff"/>
<path d="M806 296h18a22 22 0 0 1 22 22v30a22 22 0 0 1-22 22h-18z" fill="#c8d2f5"/>
<rect x="776" y="318" width="62" height="24" rx="12" fill="#141a30"/>
<rect x="784" y="325" width="46" height="10" rx="5" fill="#ff5a4d"/>
<rect x="802" y="272" width="7" height="26" fill="#26304f"/><circle cx="805" cy="270" r="8" fill="#ff6a4d"/>
</g>`

const spark = (x: number, y: number, turn: number, length: number) =>
  `<rect x="${String(x)}" y="${String(y - 3)}" width="${String(length)}" height="6" rx="3" fill="#ffe9a8" transform="rotate(${String(turn)} ${String(x)} ${String(y)}) translate(26 0)"/>`

const HIT = `
<g><path d="M764 392l9 20 21-6-10 19 19 11-22 5 4 22-18-13-15 17-1-23-22-1 17-14-12-19 21 5z" fill="#fff6d6"/>
${[-160, -118, -84, -40, 150, 112].map((a, i) => spark(766, 420, a, 26 + (i % 3) * 14)).join('')}</g>
<g stroke="#fff" stroke-width="7" stroke-linecap="round"><path d="M772 392l-17-17M828 392l17-17M772 448l-17 17M828 448l17 17"/></g>`

/** The player's own blaster, from the lower right, just fired. */
const BLASTER = `
<path d="M1010 640L786 424" stroke="#fff3c4" stroke-width="10" stroke-linecap="round" opacity=".95"/>
<path d="M1010 640L786 424" stroke="#ffb347" stroke-width="24" stroke-linecap="round" opacity=".35"/>
<g stroke-linejoin="round">
${poly('1600,900 1600,760 1420,700 1300,770 1330,900', '#2b59f0')}
${poly('1600,800 1600,760 1420,700 1384,722', '#5ad1ff')}
${poly('1290,900 1250,800 1290,752 1392,742 1430,800 1420,900', '#1a2036')}
${poly('1036,650 1064,622 1420,706 1500,800 1500,900 1300,900 1240,826', '#2b3355')}
${poly('1064,622 1086,604 1440,672 1520,770 1500,800 1420,706', '#48537f')}
${poly('1036,650 1240,826 1300,900 1210,900 1160,840 1030,676', '#1a2036')}
${poly('1010,634 1040,606 1086,640 1050,684', '#121729')}
${poly('1140,700 1330,744 1360,786 1200,752', '#5ad1ff')}
${poly('1140,700 1330,744 1336,753 1148,710', '#c9f1ff')}
${poly('1180,628 1200,574 1330,600 1330,654', '#1a2036')}
${poly('1200,574 1216,560 1346,586 1330,600', '#48537f')}
${poly('1196,618 1206,588 1226,592 1216,622', '#ff6a4d')}
${poly('1110,900 1096,838 1140,800 1230,832 1262,900', '#1a2036')}
${poly('1096,838 1140,800 1160,806 1120,850', '#3a4570')}
${poly('1010,900 1060,850 1110,870 1130,900', '#2b59f0')}
</g>
<g transform="translate(1016 646)"><path d="M0-104l22 60 62-34-34 60 66 18-66 22 32 62-60-36-22 66-20-66-62 34 34-60-66-20 66-20-32-60 58 34z" fill="#ffb347"/><path d="M0-58l12 34 36-18-20 34 38 10-38 12 18 36-34-20-12 38-12-38-36 20 20-36-38-12 38-10-18-34 34 18z" fill="#fff8e0"/></g>`

const HUD = `
<circle cx="800" cy="420" r="4" fill="#fff"/>
<g font-family="Onest" fill="#fff" font-weight="700">
<rect x="716" y="34" width="168" height="62" rx="14" fill="#160c22" opacity=".62"/><text x="800" y="79" font-size="40" text-anchor="middle">1:12</text>
<rect x="636" y="34" width="68" height="62" rx="14" fill="#2b59f0"/><text x="670" y="79" font-size="38" text-anchor="middle">7</text>
<rect x="896" y="34" width="68" height="62" rx="14" fill="#ff6a4d"/><text x="930" y="79" font-size="38" text-anchor="middle">5</text>
<g transform="translate(0 -758)"><rect x="48" y="792" width="300" height="72" rx="16" fill="#160c22" opacity=".62"/><text x="74" y="843" font-size="42">86</text><rect x="146" y="820" width="176" height="16" rx="8" fill="#fff" opacity=".28"/><rect x="146" y="820" width="151" height="16" rx="8" fill="#7ff0b2"/></g>
</g>`

export const arenaScreen = `<!doctype html><meta charset="utf-8"><style>*{margin:0}body{width:1600px;height:900px;overflow:hidden}</style><body><svg viewBox="0 0 1600 900" width="1600" height="900" style="display:block" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a3b8f"/><stop offset=".28" stop-color="#e8657a"/><stop offset=".5" stop-color="#ffc07a"/></linearGradient><linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e98468"/><stop offset="1" stop-color="#a04566"/></linearGradient></defs>${BACKDROP}${ROBOT}${HIT}${BLASTER}${HUD}</svg>`
