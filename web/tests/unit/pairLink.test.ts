import { describe, expect, it } from 'vitest'
import { parsePairLink } from '../../src/lib/pairLink.ts'

describe("the laptop's QR code", () => {
  it('gives the address and the code', () => {
    expect(parsePairLink('http://192.168.1.33:7777/?pair=123456')).toEqual({
      target: { agentId: null, name: '192.168.1.33', host: '192.168.1.33', port: 7777, https: false },
      code: '123456',
    })
    expect(parsePairLink('https://10.0.0.5:7777/?pair=000001')).toMatchObject({ target: { https: true, port: 7777 }, code: '000001' })
    expect(parsePairLink('http://laptop.local/?pair=123456')).toMatchObject({ target: { host: 'laptop.local', port: 80 } })
  })

  it.each([
    ['nothing', ''],
    ['plain text', 'hello'],
    ['a Wi-Fi code', 'WIFI:S:Home;T:WPA;P:secret;;'],
    ['a website', 'https://example.com/?pair=123456'],
    ['an address on the internet', 'http://8.8.8.8:7777/?pair=123456'],
    ['a public address dressed up as a local one', 'http://192.168.1.33.example.com:7777/?pair=123456'],
    ['a name before the address', 'http://192.168.1.33:7777@example.com/?pair=123456'],
    ['a login in the address', 'http://user:pass@192.168.1.33:7777/?pair=123456'],
    ['this phone itself', 'http://127.0.0.1:7777/?pair=123456'],
    ['no code', 'http://192.168.1.33:7777/'],
    ['a short code', 'http://192.168.1.33:7777/?pair=12345'],
    ['letters in the code', 'http://192.168.1.33:7777/?pair=12a456'],
    ['another page', 'http://192.168.1.33:7777/admin?pair=123456'],
    ['a script', 'javascript:alert(1)'],
    ['far too much text', `http://192.168.1.33:7777/?pair=123456&x=${'y'.repeat(400)}`],
  ])('refuses %s', (_what, text) => {
    expect(parsePairLink(text)).toBeNull()
  })
})
