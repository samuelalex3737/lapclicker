/** Which game is in front on the laptop, from the app name and title it already reports. */

export interface LaptopGame {
  name: string
  /** The button layout to open with. */
  layout: 'valorant' | 'krunker' | 'custom'
  /** Its anti-cheat may ignore keys and mouse movement made by software, as over Wi-Fi. */
  needsBluetooth: boolean
}

interface FrontApp {
  processName: string
  windowTitle: string
  category: string
  site: string | null
}

const game = (name: string, layout: LaptopGame['layout'] = 'custom', needsBluetooth = false): LaptopGame => ({ name, layout, needsBluetooth })

const BY_PROCESS: readonly [RegExp, LaptopGame][] = [
  [/^valorant/, game('Valorant', 'valorant', true)],
  [/^krunker/, game('Krunker', 'krunker')],
  [/^cs2$/, game('Counter-Strike 2')],
  [/^fortniteclient/, game('Fortnite')],
  [/^r5apex/, game('Apex Legends')],
  [/^overwatch$/, game('Overwatch')],
  [/^robloxplayer/, game('Roblox')],
  [/^minecraft\.windows$/, game('Minecraft')],
  [/^cod$/, game('Call of Duty')],
  [/^gta5/, game('GTA V')],
  [/^rainbowsix/, game('Rainbow Six')],
  [/^tslgame$/, game('PUBG')],
]

export function gameInFront(context: FrontApp | null): LaptopGame | null {
  if (context === null) return null
  const process = context.processName.toLowerCase().replace(/\.(exe|app)$/, '')
  for (const [pattern, found] of BY_PROCESS) if (pattern.test(process)) return found
  if (process === 'javaw' && /^minecraft/i.test(context.windowTitle)) return game('Minecraft')
  // Krunker runs in a browser tab. A search or a video about it isn't the game.
  if (context.category === 'browser' && (context.site === null || context.site === 'generic') && /^krunker\b/i.test(context.windowTitle) && !/search|wiki|reddit|twitch/i.test(context.windowTitle)) {
    return game('Krunker', 'krunker')
  }
  return null
}
