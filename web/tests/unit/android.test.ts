import { describe, expect, it } from 'vitest'
import {
  AFTER_PAIRING_GAP_MS,
  adUnits,
  bannerPlaceFor,
  bannersAllowed,
  mayShowFullScreen,
  OPENING_GAP_MS,
  TEST_AD_UNITS,
} from '../../src/ads/rules.ts'
import { Ads, type AdsBackend } from '../../src/ads/ads.ts'
import { EMPTY_BOOK, isLaptopHost, LaptopBook, parseBook, type BookData, type Target } from '../../src/lib/laptopBook.ts'
import type { MoreScreen, TabId } from '../../src/store/ui.ts'

const HOME = { agentId: 'a1b2c3d4e5f60718', name: 'LAPTOP-1', host: '192.168.1.33', port: 7777, https: false } satisfies Target

function bookWith(saved: BookData = EMPTY_BOOK) {
  const writes: BookData[] = []
  let clock = 1000
  const book = new LaptopBook(saved, (d) => writes.push(structuredClone(d)), () => (clock += 1))
  return { book, writes }
}

describe('saved laptops', () => {
  it('pairs, saves under the laptop id and talks to it there', () => {
    const { book, writes } = bookWith()
    expect(book.current()).toBeNull()
    book.beginPairing(HOME)
    expect(book.socketUrl()).toBe('ws://192.168.1.33:7777/ws')
    // Nothing is stored until the laptop accepts the code.
    expect(book.credentialStore().load()).toBeNull()
    expect(writes).toEqual([])
    book.paired(HOME.agentId, 'LAPTOP-DR7Q8MO7', { deviceId: 'dev1', token: 'tok' })
    expect(book.current()).toMatchObject({ agentId: HOME.agentId, name: 'LAPTOP-DR7Q8MO7', deviceId: 'dev1' })
    expect(book.credentialStore().load()).toEqual({ deviceId: 'dev1', token: 'tok' })
    expect(book.apiBase()).toBe('http://192.168.1.33:7777')
    expect(writes.at(-1)?.current).toBe(HOME.agentId)
  })

  it('follows a laptop to its new address without pairing again', () => {
    const { book } = bookWith()
    book.beginPairing(HOME)
    book.paired(HOME.agentId, 'LAPTOP', { deviceId: 'dev1', token: 'tok' })
    expect(book.found({ ...HOME, host: '172.20.64.133' })).toBe(true)
    expect(book.socketUrl()).toBe('ws://172.20.64.133:7777/ws')
    expect(book.credentialStore().load()).toEqual({ deviceId: 'dev1', token: 'tok' })
    // Same address again, or a laptop never paired: nothing changes.
    expect(book.found({ ...HOME, host: '172.20.64.133' })).toBe(false)
    expect(book.found({ ...HOME, agentId: 'ffffffffffffffff', host: '10.0.0.9' })).toBe(false)
  })

  it('never follows an id to an address outside the local network', () => {
    const { book } = bookWith()
    book.beginPairing(HOME)
    book.paired(HOME.agentId, 'LAPTOP', { deviceId: 'dev1', token: 'tok' })
    expect(book.found({ ...HOME, host: '8.8.8.8' })).toBe(false)
    expect(book.socketUrl()).toBe('ws://192.168.1.33:7777/ws')
    expect(() => {
      book.beginPairing({ ...HOME, agentId: null, host: 'example.com' })
    }).toThrow()
  })

  it('an address typed by hand learns its id when the laptop answers', () => {
    const { book } = bookWith()
    book.beginPairing({ agentId: null, name: '192.168.1.40', host: '192.168.1.40', port: 7790, https: false })
    book.paired('0011223344556677', 'OFFICE-PC', { deviceId: 'dev2', token: 't2' })
    expect(book.current()).toMatchObject({ agentId: '0011223344556677', name: 'OFFICE-PC', port: 7790 })
  })

  it('switches between laptops, newest first, and forgets one', () => {
    const { book } = bookWith()
    book.beginPairing(HOME)
    book.paired(HOME.agentId, 'HOME', { deviceId: 'd1', token: 't1' })
    const work = { ...HOME, agentId: '9999999999999999', host: '10.1.2.3', name: 'WORK' }
    book.beginPairing(work)
    book.paired(work.agentId, 'WORK', { deviceId: 'd2', token: 't2' })
    expect(book.list().map((l) => l.name)).toEqual(['WORK', 'HOME'])
    expect(book.select(HOME.agentId)).toBe(true)
    expect(book.credentialStore().load()).toEqual({ deviceId: 'd1', token: 't1' })
    expect(book.list().map((l) => l.name)).toEqual(['HOME', 'WORK'])
    // The laptop removed this phone (bad token): forget just that one.
    book.credentialStore().clear()
    expect(book.current()).toBeNull()
    expect(book.list().map((l) => l.name)).toEqual(['WORK'])
    expect(book.select('nope')).toBe(false)
  })

  it('cancelling a pairing goes back to the saved laptop', () => {
    const { book } = bookWith()
    book.beginPairing(HOME)
    book.paired(HOME.agentId, 'HOME', { deviceId: 'd1', token: 't1' })
    book.beginPairing({ ...HOME, agentId: '1111111111111111', host: '192.168.1.50' })
    expect(book.socketUrl()).toBe('ws://192.168.1.50:7777/ws')
    book.cancelPairing()
    expect(book.socketUrl()).toBe('ws://192.168.1.33:7777/ws')
  })

  it('reads damaged saved data as an empty book', () => {
    expect(parseBook(null)).toEqual(EMPTY_BOOK)
    expect(parseBook('{nope')).toEqual(EMPTY_BOOK)
    expect(parseBook('{"laptops":[{"agentId":""}],"current":null}')).toEqual(EMPTY_BOOK)
    const good: BookData = { laptops: [{ ...HOME, agentId: 'x', deviceId: 'd', token: 't', lastUsedAt: 1 }], current: 'x' }
    expect(parseBook(JSON.stringify(good))).toEqual(good)
  })

  it('only accepts addresses on the local network', () => {
    for (const ok of ['192.168.1.33', '10.0.0.1', '172.16.0.1', '172.31.255.255', '169.254.1.1', 'laptop.local']) {
      expect(isLaptopHost(ok), ok).toBe(true)
    }
    for (const bad of ['8.8.8.8', '172.32.0.1', '127.0.0.1', 'example.com', '192.168.1', '192.168.1.300', '']) {
      expect(isLaptopHost(bad), bad).toBe(false)
    }
  })
})

describe('where ads may appear', () => {
  const TABS: TabId[] = ['now', 'trackpad', 'keys', 'launch']
  const MORE: MoreScreen[] = ['menu', 'scenes', 'timer', 'power', 'ai', 'send', 'layouts', 'laptops', 'devices', 'settings']

  it('never on a screen that controls the laptop', () => {
    for (const tab of TABS) for (const more of MORE) expect(bannerPlaceFor(tab, more)).toBeNull()
    for (const more of ['scenes', 'timer', 'power', 'ai', 'send', 'layouts', 'devices'] as const) {
      expect(bannerPlaceFor('more', more), more).toBeNull()
    }
  })

  it('banners only on calm screens, and only upright', () => {
    expect(bannerPlaceFor('more', 'menu')).toBe('more')
    expect(bannerPlaceFor('more', 'settings')).toBe('settings')
    expect(bannerPlaceFor('more', 'laptops')).toBe('laptops')
    expect(bannersAllowed({ width: 393, height: 659 })).toBe(true)
    expect(bannersAllowed({ width: 780, height: 360 })).toBe(false)
  })

  it('full-screen ads: once after pairing, at most every 4 hours while starting', () => {
    expect(mayShowFullScreen('opening', null, 0)).toBe(true)
    expect(mayShowFullScreen('opening', 0, OPENING_GAP_MS - 1)).toBe(false)
    expect(mayShowFullScreen('opening', 0, OPENING_GAP_MS)).toBe(true)
    expect(mayShowFullScreen('paired', 0, AFTER_PAIRING_GAP_MS - 1)).toBe(false)
    expect(mayShowFullScreen('paired', 0, AFTER_PAIRING_GAP_MS)).toBe(true)
    // A clock that went backwards never blocks ads forever.
    expect(mayShowFullScreen('opening', 10_000, 5_000)).toBe(true)
  })

  it("uses Google's test ads unless all four real ids are given", () => {
    expect(adUnits({})).toEqual({ ...TEST_AD_UNITS, testing: true })
    expect(adUnits({ banner: 'ca-app-pub-1/2' })).toEqual({ ...TEST_AD_UNITS, testing: true })
    const real = { banner: 'ca-app-pub-1/2', interstitial: 'ca-app-pub-1/3', appOpen: 'ca-app-pub-1/4', rewarded: 'ca-app-pub-1/5' }
    expect(adUnits({ ...real, appOpen: '' })).toEqual({ ...TEST_AD_UNITS, testing: true })
    expect(adUnits({ ...real, rewarded: '' })).toEqual({ ...TEST_AD_UNITS, testing: true })
    expect(adUnits(real)).toEqual({ ...real, testing: false })
  })
})

describe('ads in use', () => {
  function fake(start: () => Promise<boolean> = () => Promise.resolve(true), load: () => Promise<void> = () => Promise.resolve(), showReward: () => Promise<boolean> = () => Promise.resolve(true)) {
    const calls: string[] = []
    const note = (name: string) => () => {
      calls.push(name)
      return Promise.resolve()
    }
    const backend: AdsBackend = {
      start,
      showBanner: note('show'),
      hideBanner: note('hide'),
      showInterstitial: note('interstitial'),
      loadOpening: load,
      showOpening: note('opening'),
      loadReward: load,
      showReward: () => {
        calls.push('reward')
        return showReward()
      },
      onBannerHeight: () => undefined,
      privacyOptionsRequired: () => false,
      showPrivacyOptions: () => Promise.resolve(),
    }
    return { ads: new Ads(backend), calls }
  }

  it('a banner still loading never lands on the control screen opened meanwhile', async () => {
    let started: (ok: boolean) => void = () => undefined
    const { ads, calls } = fake(() => new Promise((resolve) => (started = resolve)))
    const banner = ads.banner('more', 60)
    await Promise.resolve()
    const left = ads.noBanner()
    started(true)
    await Promise.all([banner, left])
    expect(calls).toEqual([])
    await ads.banner('settings', 60)
    await ads.noBanner()
    expect(calls).toEqual(['show', 'hide'])
  })

  it('tries again after a failed start (offline at launch), instead of no ads all session', async () => {
    let online = false
    const { ads, calls } = fake(() => (online ? Promise.resolve(true) : Promise.reject(new Error('offline'))))
    await ads.banner('more', 0)
    expect(calls).toEqual([])
    online = true
    await ads.noBanner()
    await ads.banner('more', 0)
    expect(calls).toEqual(['show'])
  })

  it("the start-up ad shows only if it is in time, never after the app's controls", async () => {
    const inTime = fake()
    await inTime.ads.opening(50)
    await inTime.ads.opening(50)
    expect(inTime.calls).toEqual(['opening'])
    const late = fake(undefined, () => new Promise((resolve) => setTimeout(resolve, 60)))
    await late.ads.opening(10)
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(late.calls).toEqual([])
  })

  it('an asked-for ad says whether it was watched, closed early or never came', async () => {
    const now = () => Promise.resolve()
    const yes = () => Promise.resolve(true)
    expect(await fake().ads.reward()).toBe('earned')
    expect(await fake(yes, now, () => Promise.resolve(false)).ads.reward()).toBe('skipped')
    expect(await fake(yes, now, () => Promise.reject(new Error('no activity'))).ads.reward()).toBe('none')
    expect(await fake(yes, () => Promise.reject(new Error('no fill'))).ads.reward()).toBe('none')
    // No consent: no ad is even asked for.
    const refused = fake(() => Promise.resolve(false))
    expect(await refused.ads.reward()).toBe('none')
    // Too slow: the person gets an answer, and no ad jumps up later.
    const slow = fake(yes, () => new Promise((resolve) => setTimeout(resolve, 60)))
    expect(await slow.ads.reward(10)).toBe('none')
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect([...refused.calls, ...slow.calls]).toEqual([])
  })
})
