import { describe, it, expect } from 'vitest'
import { decodeBoard, encodeBoard, looksLikeShareLink } from '@/utils/share'

const glider = [
  [0, 1, 0, 0],
  [0, 0, 1, 0],
  [1, 1, 1, 0],
]

describe('encodeBoard / decodeBoard', () => {
  it('round-trips a board', () => {
    const hash = encodeBoard(glider)
    expect(hash).toMatch(/^w=4&h=3&c=[A-Za-z0-9_-]+$/)
    expect(decodeBoard(hash)).toEqual({ grid: glider, wrap: false })
    expect(decodeBoard(`#${hash}`)).toEqual({ grid: glider, wrap: false })
  })

  it('encodes cells row-major, most significant bit first', () => {
    // 0100 0010 | 1110 (0000 padding) -> 0x42 0xe0
    expect(encodeBoard(glider)).toBe('w=4&h=3&c=QuA')
  })

  it('round-trips a 1x1 board and a full 100x100 random board', () => {
    expect(decodeBoard(encodeBoard([[1]]))?.grid).toEqual([[1]])
    expect(decodeBoard(encodeBoard([[0]]))?.grid).toEqual([[0]])
    const big = Array.from({ length: 100 }, () =>
      Array.from({ length: 100 }, () => (Math.random() < 0.5 ? 1 : 0)),
    )
    const hash = encodeBoard(big)
    expect(hash.length).toBeLessThan(1700)
    expect(decodeBoard(hash)?.grid).toEqual(big)
  })

  it('round-trips a non-square board', () => {
    const board = [
      [1, 0, 1, 1, 0, 0, 0, 1, 1],
      [0, 1, 1, 0, 1, 0, 1, 0, 0],
    ]
    expect(decodeBoard(encodeBoard(board))?.grid).toEqual(board)
  })

  it('round-trips the Wrap edges setting', () => {
    expect(encodeBoard(glider, true)).toBe('w=4&h=3&c=QuA&wrap=1')
    expect(encodeBoard(glider, false)).toBe('w=4&h=3&c=QuA')
    expect(decodeBoard(encodeBoard(glider, true))).toEqual({
      grid: glider,
      wrap: true,
    })
    expect(decodeBoard(`#${encodeBoard(glider, true)}`)?.wrap).toBe(true)
    expect(decodeBoard(encodeBoard(glider, false))?.wrap).toBe(false)
    // The key's position doesn't matter
    expect(decodeBoard('wrap=1&w=4&h=3&c=QuA')).toEqual({
      grid: glider,
      wrap: true,
    })
  })

  it.each([
    ['w=4&h=3&c=QuA', 'missing'],
    ['w=4&h=3&c=QuA&wrap=', 'empty'],
    ['w=4&h=3&c=QuA&wrap=0', '0'],
    ['w=4&h=3&c=QuA&wrap=true', 'true'],
    ['w=4&h=3&c=QuA&wrap=01', '01'],
  ])('reads %j as Wrap edges off (%s)', (hash) => {
    // Never a reason to reject the board itself
    expect(decodeBoard(hash)).toEqual({ grid: glider, wrap: false })
  })

  it.each([
    ['', 'empty'],
    ['w=4&h=3', 'missing cells'],
    ['h=3&c=QuA', 'missing width'],
    ['w=0&h=3&c=', 'zero width'],
    ['w=101&h=1&c=' + 'A'.repeat(17), 'width over 100'],
    ['w=4.0&h=3&c=QuA', 'non-integer width'],
    ['w=-4&h=3&c=QuA', 'negative width'],
    ['w=4&h=3&c=Qu', 'too few cells'],
    ['w=4&h=3&c=QuAA', 'too many cells'],
    ['w=4&h=3&c=Qu+', 'non-base64url character'],
    ['w=4&h=3&c=QuE', 'set padding bits'],
    ['w=4&h=3&c=Q', 'impossible base64 length'],
    ['w=4&h=3&c=Q&wrap=1', 'invalid board with wrap'],
  ])('rejects %j (%s)', (hash) => {
    expect(decodeBoard(hash)).toBeNull()
  })
})

describe('looksLikeShareLink', () => {
  it.each([
    ['#w=4&h=3&c=Q', 'cut-off cells'],
    ['w=4&h=3', 'missing cells'],
    ['#w=4', 'only the width'],
    ['#h=3', 'only the height'],
    ['#c=QuA', 'only the cells'],
    ['#w=101&h=1&c=A', 'size out of range'],
    ['#w=4&h=3&c=QuA', 'a valid link'],
  ])('treats %j as a share link (%s)', (hash) => {
    expect(looksLikeShareLink(hash)).toBe(true)
  })

  it.each([
    ['', 'empty'],
    ['#', 'just the #'],
    ['#about', 'an anchor'],
    ['#wrap=1', 'only wrap'],
    ['#width=4&cells=Q', 'other keys'],
  ])('does not treat %j as a share link (%s)', (hash) => {
    expect(looksLikeShareLink(hash)).toBe(false)
  })
})
