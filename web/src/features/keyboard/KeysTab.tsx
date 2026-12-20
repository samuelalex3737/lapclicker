import { client, useConnection } from '../../store/remote.ts'
import { Card, SegmentedControl } from '../../ui/primitives.tsx'
import { FeatureGate } from '../FeatureGate.tsx'
import { LayoutPad } from '../layouts/LayoutPad.tsx'
import { useUi } from '../../store/ui.ts'
import { KeyPad } from './KeyPad.tsx'

const MODES = [
  { value: 'type', label: 'Typing' },
  { value: 'buttons', label: 'Buttons' },
] as const

export function KeysTab() {
  const session = useConnection((s) => s.session)
  const keysMode = useUi((s) => s.keysMode)
  const setKeysMode = useUi((s) => s.setKeysMode)
  if (session === null) return null

  return (
    <div className="flex flex-col gap-2.5 pt-1 short:gap-2">
      <h1 className="sr-only">Keys</h1>
      {session.role !== 'owner' ? (
        <Card>
          <p className="text-[var(--color-text-secondary)]">Only the owner can type on this laptop.</p>
        </Card>
      ) : (
        <FeatureGate feature="input" title="Typing">
          <div className={keysMode === 'buttons' ? '' : 'land:hidden'}>
          <SegmentedControl label="Keys mode" options={MODES} value={keysMode} onChange={setKeysMode} />
          </div>
          {keysMode === 'buttons' ? (
            <LayoutPad />
          ) : (
            <KeyPad target={client} os={session.os}>
              <div className="hidden land:block">
                <SegmentedControl label="Keys mode" options={MODES} value={keysMode} onChange={setKeysMode} />
              </div>
            </KeyPad>
          )}
        </FeatureGate>
      )}
    </div>
  )
}
