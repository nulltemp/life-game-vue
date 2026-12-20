import { describe, it, expect } from 'vitest'
import type { Grid } from '@/utils/life'
import { findPattern, PATTERNS, placePattern } from '@/utils/patterns'
import { parseRle, RLE_LINE_LENGTH, toRle } from '@/utils/rle'

const rowsOf = (text: string) => {
  const result = parseRle(text)
  if (!result.ok) {
    throw new Error(`expected a pattern, got: ${result.reason}`)
  }
  return result.pattern.rows
}

const reasonOf = (text: string) => {
  const result = parseRle(text)
  if (result.ok) {
    throw new Error('expected the pattern to be rejected')
  }
  return result.reason
}

const gridOf = (rows: string[]): Grid =>
  rows.map((row) => [...row].map((cell) => (cell === 'O' ? 1 : 0)))

// As LifeWiki hands it out (comments, header, body wrapped at 70 characters)
const GOSPER_GLIDER_GUN = `#N Gosper glider gun
#O Bill Gosper
#C A true period 30 glider gun.
#C The first known gun and the first known finite pattern with unbounded growth.
#C www.conwaylife.com/wiki/index.php?title=Gosper_glider_gun
x = 36, y = 9, rule = B3/S23
24bo11b$22bobo11b$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o14b$2o8b
o3bob2o4bobo11b$10bo5bo7bo11b$11bo3bo20b$12b2o22b!
`

describe('parseRle', () => {
  it('reads a glider', () => {
    expect(
      rowsOf('#N Glider\nx = 3, y = 3, rule = B3/S23\nbo$2bo$3o!'),
    ).toEqual(findPattern('glider')!.rows)
  })

  it("reads LifeWiki's Gosper glider gun", () => {
    expect(rowsOf(GOSPER_GLIDER_GUN)).toEqual(
      findPattern('gosper-glider-gun')!.rows,
    )
  })

  it('pads rows to the header size and keeps empty rows', () => {
    // Trailing dead cells and whole empty rows are left out of RLE
    expect(rowsOf('x = 4, y = 4\no2$3bo!')).toEqual([
      'O...',
      '....',
      '...O',
      '....',
    ])
  })

  it('accepts the rule in any case, with spaces, or as 23/3', () => {
    for (const rule of ['B3/S23', 'b3/s23', 'B3 / S23', '23/3']) {
      expect(rowsOf(`x = 3, y = 1, rule = ${rule}\n3o!`)).toEqual(['OOO'])
    }
  })

  it('reads a body without a header, sized by the body', () => {
    expect(rowsOf('bo$2bo$3o!')).toEqual(['.O.', '..O', 'OOO'])
  })

  it('ignores whitespace, CRLF, a trailing $ and text after !', () => {
    expect(
      rowsOf('x = 3, y = 3\r\nb o$2b\r\no$\n3o$! this is ignored $$$ 5o'),
    ).toEqual(['.O.', '..O', 'OOO'])
  })

  it('accepts a missing !', () => {
    expect(rowsOf('x = 3, y = 1\n3o')).toEqual(['OOO'])
  })

  it('accepts a 100x100 pattern', () => {
    const line = '100o$'.repeat(100)
    expect(rowsOf(`x = 100, y = 100\n${line}!`)).toHaveLength(100)
  })

  it('rejects other rules', () => {
    expect(reasonOf('x = 3, y = 3, rule = B36/S23\nbo$2bo$3o!')).toContain(
      'B36/S23',
    )
    expect(reasonOf('x = 3, y = 3, rule = B3/S23/H\nbo$2bo$3o!')).toContain(
      "Conway's Life",
    )
  })

  it('rejects patterns larger than the board', () => {
    expect(reasonOf('x = 101, y = 3\n101o!')).toContain('at most 100×100')
    expect(reasonOf('x = 3, y = 101\n3o!')).toContain('at most 100×100')
    expect(reasonOf('101o!')).toContain('larger than the board')
    expect(reasonOf(`${'o$'.repeat(101)}!`)).toContain('larger than the board')
  })

  it('rejects a body larger than the header', () => {
    expect(reasonOf('x = 2, y = 3\nbo$2bo$3o!')).toContain(
      'larger than its header',
    )
    expect(reasonOf('x = 3, y = 2\nbo$2bo$3o!')).toContain(
      'larger than its header',
    )
    // A huge run count is rejected without building the row first
    expect(reasonOf('x = 3, y = 3\n999999999o!')).toContain(
      'larger than its header',
    )
  })

  it('rejects other letters, including multi-state ones', () => {
    expect(reasonOf('x = 3, y = 1\n2oA!')).toContain('"A"')
    expect(reasonOf('x = 3, y = 1\n.o.!')).toContain('"."')
  })

  it('rejects broken input', () => {
    expect(reasonOf('')).toContain('Paste')
    expect(reasonOf('# just a comment\n\n')).toContain('Paste')
    expect(reasonOf('x = 3\n3o!')).toContain('header')
    expect(reasonOf('x = 0, y = 0\n!')).toContain('empty')
    expect(reasonOf('x = 3, y = 1\n3o2!')).toContain('run count 2')
    expect(reasonOf('x = 3, y = 1\n0o!')).toContain('at least 1')
    expect(reasonOf('!')).toContain('no cells')
  })
})

describe('toRle', () => {
  it('writes a glider like LifeWiki does', () => {
    expect(toRle(gridOf(findPattern('glider')!.rows))).toBe(
      'x = 3, y = 3, rule = B3/S23\nbo$2bo$3o!\n',
    )
  })

  it('writes only the bounding box of the live cells', () => {
    const board = placePattern(findPattern('blinker')!, 10, 10)
    expect(toRle(board)).toBe('x = 3, y = 1, rule = B3/S23\n3o!\n')
  })

  it('merges empty rows into the $ count and drops trailing dead cells', () => {
    expect(toRle(gridOf(['O...', '....', '....', '...O']))).toBe(
      'x = 4, y = 4, rule = B3/S23\no3$3bo!\n',
    )
  })

  it('writes an empty board as 0x0', () => {
    expect(
      toRle([
        [0, 0],
        [0, 0],
      ]),
    ).toBe('x = 0, y = 0, rule = B3/S23\n!\n')
    expect(parseRle(toRle([[0]])).ok).toBe(false)
  })

  it(`wraps lines at ${RLE_LINE_LENGTH} characters without splitting items`, () => {
    // Alternating cells: every item is one character, 99 of them per row
    const board = Array.from({ length: 100 }, (_, i) =>
      Array.from({ length: 100 }, (_, j) => (i + j) % 2),
    )
    const lines = toRle(board).trimEnd().split('\n').slice(1)
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(RLE_LINE_LENGTH)
    }
    expect(rowsOf(toRle(board))).toEqual(
      board.map((row) => row.map((cell) => (cell ? 'O' : '.')).join('')),
    )
  })

  it('round-trips every preset', () => {
    for (const pattern of PATTERNS) {
      expect(rowsOf(toRle(gridOf(pattern.rows)))).toEqual(pattern.rows)
    }
  })

  it('round-trips random boards (up to their bounding box)', () => {
    let seed = 1
    const random = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let n = 0; n < 20; n++) {
      const height = 1 + Math.floor(random() * 30)
      const width = 1 + Math.floor(random() * 30)
      // Live border cells, so the bounding box is the whole board
      const board = Array.from({ length: height }, (_, i) =>
        Array.from({ length: width }, (_, j) =>
          i === 0 || j === 0 || i === height - 1 || j === width - 1
            ? 1
            : random() < 0.3
              ? 1
              : 0,
        ),
      )
      expect(gridOf(rowsOf(toRle(board)))).toEqual(board)
    }
  })
})
