import { describe, expect, it } from 'vitest'
import { authProof } from '../../src/lib/proof.ts'

// Shared with agent/tests/test_android_app.py: the phone and the laptop must agree exactly.
const VECTORS = [
  ['lapclicker-test-token', 'ab'.repeat(32), '57ba0368f2f58bf7095fafe3355d1c569e31a3d6f35ff9828b2e3b130733fe93'],
  ['pässwörd ✓', '0123456789abcdef'.repeat(4), '035812cb2d8c54429c9aff71e6ac41e1332fcd75bd2acabbed71de2e707e7e0a'],
] as const

describe('auth.prove proof', () => {
  it.each(VECTORS)('matches the laptop for %s', async (token, nonce, expected) => {
    expect(await authProof(token, nonce, globalThis.crypto.subtle)).toBe(expected)
  })

  it('changes with the nonce, so a recorded proof is useless later', async () => {
    const a = await authProof('t', 'a'.repeat(64), globalThis.crypto.subtle)
    const b = await authProof('t', 'b'.repeat(64), globalThis.crypto.subtle)
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
  })
})
