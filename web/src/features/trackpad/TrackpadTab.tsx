import { client, useConnection } from '../../store/remote.ts'
import { Card, SegmentedControl } from '../../ui/primitives.tsx'
import { useUi, type Surface } from '../../store/ui.ts'
import { FeatureGate } from '../FeatureGate.tsx'
import { GamerStart } from '../gamer/GamerStart.tsx'
import { ScreenPreview } from '../preview/ScreenPreview.tsx'
import { AirMouse } from './AirMouse.tsx'
import { Trackpad } from './Trackpad.tsx'
import { useTrackpadSettings } from './useTrackpadSettings.ts'

const SURFACES: readonly { value: Surface; label: string }[] = [
  { value: 'trackpad', label: 'Trackpad' },
  { value: 'screen', label: 'Screen' },
]
const AIR: { value: Surface; label: string } = { value: 'air', label: 'Air mouse' }
// Gamer mode is in the Android app only.
const GAMES: readonly { value: Surface; label: string }[] = __ANDROID__ ? [{ value: 'games', label: 'Games' }] : []

export function TrackpadTab() {
  const session = useConnection((s) => s.session)
  const [settings] = useTrackpadSettings()
  const picked = useUi((s) => s.surface)
  const setSurface = useUi((s) => s.setSurface)
  const surface = picked === 'air' && !settings.airMouse ? 'trackpad' : picked
  if (session === null) return null
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 pt-2">
      <SegmentedControl label="Surface" options={[...SURFACES, ...(settings.airMouse ? [AIR] : []), ...GAMES]} value={surface} onChange={setSurface} />
      {__ANDROID__ && surface === 'games' ? (
        <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto">
          <GamerStart mode="wifi" />
        </div>
      ) : surface === 'air' ? (
        <FeatureGate feature="input" title="The air mouse">
          <AirMouse client={client} session={session} />
        </FeatureGate>
      ) : surface === 'trackpad' ? (
        <FeatureGate feature="input" title="The trackpad">
          <Trackpad client={client} session={session} />
        </FeatureGate>
      ) : (
        // The screen on top (or on the left when sideways) with a trackpad under it: tap the
        // picture to click a spot, or steer the pointer, which is drawn in the picture.
        <div className="flex min-h-0 flex-1 flex-col gap-2 landscape:flex-row landscape:gap-3" data-testid="screen-and-trackpad">
          {session.role !== 'owner' ? (
            <Card>
              <p className="text-[var(--color-text-secondary)]">Only the owner can see and click the laptop screen.</p>
            </Card>
          ) : (
            <FeatureGate feature="preview" title="Screen preview">
              <ScreenPreview client={client} withTrackpad />
            </FeatureGate>
          )}
          <FeatureGate feature="input" title="The trackpad">
            <Trackpad client={client} session={session} />
          </FeatureGate>
        </div>
      )}
    </div>
  )
}
