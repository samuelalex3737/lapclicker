import { beforeEach, describe, expect, it, vi } from 'vitest'

const reward = vi.hoisted(() => vi.fn<() => Promise<'earned' | 'skipped' | 'none'>>())
vi.mock('../../src/ads/ads.ts', () => ({ ads: { reward } }))

import { canAddTime, MOST_MS, PER_AD_MS, played, readLeft, timeWords, usePlayTime, watchForTime } from '../../src/store/playTime.ts'

const left = () => usePlayTime.getState().leftMs

describe('play time from video ads', () => {
  beforeEach(() => {
    vi.stubGlobal('__ANDROID__', true)
    usePlayTime.setState({ leftMs: 0, busy: false, problem: null })
    reward.mockReset()
  })

  it('reads only sensible stored values, never more than can be saved up', () => {
    for (const bad of [null, '', 'x', '-5', 'NaN', 'Infinity']) expect(readLeft(bad)).toBe(0)
    expect(readLeft('90000')).toBe(90_000)
    expect(readLeft('999999999999')).toBe(MOST_MS)
  })

  it('gives 30 minutes for a watched ad, and nothing for one closed early or missing', async () => {
    reward.mockResolvedValueOnce('skipped')
    await watchForTime()
    expect(left()).toBe(0)
    expect(usePlayTime.getState().problem).toMatch(/closed early/)
    reward.mockResolvedValueOnce('none')
    await watchForTime()
    expect(left()).toBe(0)
    expect(usePlayTime.getState().problem).toMatch(/no ad to show/)
    reward.mockResolvedValueOnce('earned')
    await watchForTime()
    expect(left()).toBe(PER_AD_MS)
    expect(usePlayTime.getState()).toMatchObject({ busy: false, problem: null })
  })

  it('two quick taps show one ad, and no ad is shown that would give less than it says', async () => {
    let done: (r: 'earned') => void = () => undefined
    reward.mockReturnValueOnce(new Promise((resolve) => (done = resolve)))
    const first = watchForTime()
    await watchForTime()
    done('earned')
    await first
    expect(reward).toHaveBeenCalledTimes(1)
    usePlayTime.setState({ leftMs: MOST_MS - PER_AD_MS + 1 })
    expect(canAddTime(left())).toBe(false)
    await watchForTime()
    expect(reward).toHaveBeenCalledTimes(1)
    expect(canAddTime(MOST_MS - PER_AD_MS)).toBe(true)
  })

  it('uses up what was played, but not hours after the phone slept, and stops at zero', () => {
    usePlayTime.setState({ leftMs: 10_000 })
    played(1000)
    expect(left()).toBe(9000)
    played(3_600_000)
    expect(left()).toBe(7000)
    played(-500)
    expect(left()).toBe(7000)
    for (let i = 0; i < 10; i++) played(1000)
    expect(left()).toBe(0)
  })

  it('says how much is left', () => {
    expect(timeWords(PER_AD_MS)).toBe('30 min')
    expect(timeWords(60_001)).toBe('2 min')
    expect(timeWords(59_500)).toBe('60 s')
    expect(timeWords(900)).toBe('1 s')
  })
})
