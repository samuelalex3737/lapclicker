/**
 * The laptop's QR code: the address of its page with the pairing code, for example
 * `http://192.168.1.33:7777/?pair=123456`. Anything may be on a QR code, so only exactly that is
 * accepted, and only for an address on the local network.
 */
import { isLaptopHost, type Target } from './laptopBook.ts'

export interface PairLink {
  target: Target
  code: string
}

export function parsePairLink(text: string): PairLink | null {
  if (text.length > 300 || !URL.canParse(text)) return null
  const url = new URL(text)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username !== '' || url.password !== '' || url.pathname !== '/') return null
  const code = url.searchParams.get('pair')
  if (code === null || !/^\d{6}$/.test(code) || !isLaptopHost(url.hostname)) return null
  const https = url.protocol === 'https:'
  const port = url.port === '' ? (https ? 443 : 80) : Number(url.port)
  return { target: { agentId: null, name: url.hostname, host: url.hostname, port, https }, code }
}
