import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  copyLinkEvent,
  openSharedEvent,
  placePatternEvent,
  startEvent,
} from '@/utils/analyticsEvents'
import { track } from '@/utils/analytics'
import { PATTERNS } from '@/utils/patterns'

describe('analyticsEvents', () => {
  it('builds lg_start with the board size and Wrap edges', () => {
    expect(startEvent({ width: 40, height: 10, wrap: true })).toEqual({
      name: 'lg_start',
      params: { width: 40, height: 10, wrap: true },
    })
  })

  it('builds lg_place_pattern with the preset id', () => {
    expect(placePatternEvent('pulsar')).toEqual({
      name: 'lg_place_pattern',
      params: { pattern: 'pulsar' },
    })
  })

  it('builds lg_copy_link with whether the copy worked', () => {
    expect(copyLinkEvent(true)).toEqual({
      name: 'lg_copy_link',
      params: { success: true },
    })
    expect(copyLinkEvent(false).params).toEqual({ success: false })
  })

  it('builds lg_open_shared with the size and Wrap edges only', () => {
    expect(openSharedEvent({ width: 4, height: 3, wrap: false })).toEqual({
      name: 'lg_open_shared',
      params: { width: 4, height: 3, wrap: false },
    })
  })

  it('never copies extra fields into the params', () => {
    const board = { width: 4, height: 3, wrap: false, cells: 'QuA' }
    expect(Object.keys(startEvent(board).params)).toEqual([
      'width',
      'height',
      'wrap',
    ])
    expect(Object.keys(openSharedEvent(board).params)).toEqual([
      'width',
      'height',
      'wrap',
    ])
  })

  it('prefixes every event name with lg_', () => {
    const board = { width: 1, height: 1, wrap: false }
    const events = [
      startEvent(board),
      openSharedEvent(board),
      copyLinkEvent(true),
      ...PATTERNS.map((pattern) => placePatternEvent(pattern.id)),
    ]
    for (const event of events) {
      expect(event.name).toMatch(/^lg_[a-z_]+$/)
    }
  })
})

describe('track', () => {
  afterEach(() => {
    delete window.gtag
  })

  it('sends nothing when gtag is not defined', () => {
    expect(window.gtag).toBeUndefined()
    expect(() => track(copyLinkEvent(true))).not.toThrow()
  })

  it('sends the event through gtag when it is defined', () => {
    const gtag = vi.fn()
    window.gtag = gtag
    track(placePatternEvent('glider'))
    expect(gtag).toHaveBeenCalledWith('event', 'lg_place_pattern', {
      pattern: 'glider',
    })
  })

  it('swallows an error thrown by gtag', () => {
    window.gtag = () => {
      throw new Error('blocked')
    }
    expect(() => track(copyLinkEvent(false))).not.toThrow()
  })
})
