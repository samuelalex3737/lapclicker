/**
 * `auth.prove`: reconnect without sending the token. The proof is
 * hex(HMAC-SHA256(key = SHA-256(token), msg = nonce)), the same formula the laptop checks
 * (docs/PROTOCOL.md). Needs Web Crypto, which browsers only offer on secure pages: the
 * Android app (http://localhost counts as secure) and HTTPS mode have it; a plain-http
 * page falls back to `auth.resume`.
 */

const encoder = new TextEncoder()

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function authProof(token: string, nonce: string, subtle: SubtleCrypto): Promise<string> {
  const keyBytes = await subtle.digest('SHA-256', encoder.encode(token))
  const key = await subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await subtle.sign('HMAC', key, encoder.encode(nonce)))
}

/** This page's Web Crypto, or null where browsers withhold it (plain http on the LAN). */
export function pageCrypto(): SubtleCrypto | null {
  const crypto = globalThis.crypto as Crypto | undefined
  return crypto?.subtle ?? null
}
