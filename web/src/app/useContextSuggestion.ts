import { useEffect } from 'react'
import { gameInFront } from '../features/gamer/games.ts'
import { suggestMode } from '../lib/adaptive.ts'
import { CALL_LAYOUTS, matchLayout } from '../lib/layouts.ts'
import { playGame } from '../store/gamer.ts'
import { usePremium } from '../store/premium.ts'
import { useConnection, useLaptopContext, useLayouts } from '../store/remote.ts'
import { useUi } from '../store/ui.ts'

interface Suggestion {
  key: string
  text: string
  /** What the button says; "Switch" unless given. */
  action?: string
}

/**
 * What is in focus on the laptop suggests a better control surface ("Netflix in focus -
 * movie controls"). With auto-switch on, the switch happens by itself (never away from the
 * trackpad mid-use) and no suggestion is shown.
 */
export function useContextSuggestion(): { suggestion: Suggestion | null; accept: () => void; dismiss: () => void } {
  const context = useLaptopContext((s) => s.context)
  const layouts = useLayouts((s) => s.layouts)
  const { tab, surface, mode, dismissedBanner, autoSwitch, keysMode, setMode, setTab, setKeysMode, setLayoutPick, dismissBanner, showGames } =
    useUi()
  const owner = useConnection((s) => s.session?.role === 'owner')
  const premium = usePremium((s) => s.premium)
  const suggestion = suggestMode(context)
  const effective = mode === 'auto' ? 'music' : mode
  const alreadyThere = suggestion !== null && suggestion.mode === effective && tab === 'now'

  // A call app in front (Zoom, Teams, Meet) offers its call buttons instead.
  const layout = suggestion === null ? matchLayout(layouts, context) : null
  const callLayout = layout !== null && CALL_LAYOUTS.has(layout.id) ? layout : null
  const layoutKey = callLayout !== null && context !== null ? `layout:${callLayout.id}|${context.processName}` : null
  const onCallButtons = tab === 'keys' && keysMode === 'buttons'

  useEffect(() => {
    if (!autoSwitch || suggestion === null) return
    setMode(suggestion.mode)
    if (tab !== 'trackpad') setTab('now')
    // Only react to the context changing, not to tab changes the person makes afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSwitch, suggestion?.key])

  // A game in front offers gamer mode (Android app): the moment someone wants it.
  const game = __ANDROID__ && owner ? gameInFront(context) : null
  if (game !== null) {
    const key = `game:${game.name}`
    const there = tab === 'trackpad' && surface === 'games'
    return {
      suggestion: !there && dismissedBanner !== key ? { key, text: `Play ${game.name}?`, action: 'Play' } : null,
      accept: () => {
        // A game that ignores Wi-Fi input opens the page that says to use Bluetooth.
        if (premium && !game.needsBluetooth) playGame('wifi', game.layout)
        else showGames()
      },
      dismiss: () => {
        dismissBanner(key)
      },
    }
  }

  if (callLayout !== null && layoutKey !== null) {
    const showCall = !onCallButtons && dismissedBanner !== layoutKey
    return {
      suggestion: showCall ? { key: layoutKey, text: `${callLayout.name} in focus - call buttons` } : null,
      accept: () => {
        setLayoutPick(null)
        setKeysMode('buttons')
        setTab('keys')
      },
      dismiss: () => {
        dismissBanner(layoutKey)
      },
    }
  }

  const show = suggestion !== null && !alreadyThere && dismissedBanner !== suggestion.key && !autoSwitch
  return {
    suggestion: show ? { key: suggestion.key, text: suggestion.text } : null,
    accept: () => {
      if (suggestion === null) return
      setMode(suggestion.mode)
      setTab('now')
    },
    dismiss: () => {
      if (suggestion !== null) dismissBanner(suggestion.key)
    },
  }
}

export type ContextSuggestion = ReturnType<typeof useContextSuggestion>
