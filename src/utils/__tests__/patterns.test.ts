import { describe, it, expect } from 'vitest'
import { isSameGrid, nextGeneration, type Grid } from '@/utils/life'
import {
  MAX_BOARD_SIZE,
  PATTERN_MARGIN,
  PATTERNS,
  boardSizeFor,
  findPattern,
  patternHeight,
  patternWidth,
  placePattern,
} from '@/utils/patterns'

const population = (grid: Grid) =>
  grid.flat().filter((cell) => cell === 1).length

const run = (grid: Grid, generations: number, wrap = false) => {
  for (let n = 0; n < generations; n++) {
    grid = nextGeneration(grid, wrap)
  }
  return grid
}

describe('PATTERNS', () => {
  it('has unique ids and rectangular rows of O and .', () => {
    const ids = PATTERNS.map((pattern) => pattern.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const pattern of PATTERNS) {
      expect(pattern.rows.length).toBeGreaterThan(0)
      for (const row of pattern.rows) {
        expect(row).toMatch(/^[O.]+$/)
        expect(row).toHaveLength(patternWidth(pattern))
      }
      expect(patternHeight(pattern)).toBeLessThanOrEqual(MAX_BOARD_SIZE)
      expect(patternWidth(pattern)).toBeLessThanOrEqual(MAX_BOARD_SIZE)
    }
  })

  it('includes the glider, pulsar and Gosper glider gun', () => {
    expect(findPattern('glider')).toBeDefined()
    expect(findPattern('pulsar')).toBeDefined()
    expect(findPattern('gosper-glider-gun')).toBeDefined()
    expect(findPattern('nope')).toBeUndefined()
  })

  it('draws the patterns correctly', () => {
    // Blinker, toad, beacon: period 2; pulsar: period 3
    for (const [id, period] of [
      ['blinker', 2],
      ['toad', 2],
      ['beacon', 2],
      ['pulsar', 3],
    ] as const) {
      const grid = placePattern(findPattern(id)!, 20, 20)
      expect(isSameGrid(run(grid, 1), grid)).toBe(false)
      expect(run(grid, period)).toEqual(grid)
    }
    // The glider gun is back after 30 generations, plus one new glider
    const gun = placePattern(findPattern('gosper-glider-gun')!, 30, 50)
    expect(population(gun)).toBe(36)
    const later = run(gun, 30)
    expect(population(later)).toBe(36 + 5)
    // The lightweight spaceship moves two cells left every 4 generations
    const lwss = placePattern(findPattern('lwss')!, 10, 20)
    const moved = run(lwss, 4)
    expect(population(moved)).toBe(9)
    expect(moved).toEqual(lwss.map((row) => [...row.slice(2), 0, 0]))
  })
})

describe('boardSizeFor', () => {
  const pulsar = findPattern('pulsar')!
  it('keeps a board the pattern fits on', () => {
    expect(boardSizeFor(pulsar, 13, 20)).toEqual({ height: 13, width: 20 })
  })

  it('grows each side that is too small to the pattern plus a margin', () => {
    expect(boardSizeFor(pulsar, 10, 30)).toEqual({
      height: 13 + PATTERN_MARGIN * 2,
      width: 30,
    })
    const gun = findPattern('gosper-glider-gun')!
    expect(boardSizeFor(gun, 10, 10)).toEqual({
      height: 10,
      width: 36 + PATTERN_MARGIN * 2,
    })
  })

  it('never grows past the maximum board size', () => {
    const wide = { id: 'wide', name: 'Wide', rows: ['O'.repeat(99)] }
    expect(boardSizeFor(wide, 10, 10)).toEqual({ height: 10, width: 100 })
  })
})

describe('placePattern', () => {
  it('centers the pattern on an otherwise empty board', () => {
    expect(placePattern(findPattern('glider')!, 5, 5)).toEqual([
      [0, 0, 0, 0, 0],
      [0, 0, 1, 0, 0],
      [0, 0, 0, 1, 0],
      [0, 1, 1, 1, 0],
      [0, 0, 0, 0, 0],
    ])
    // Rounded towards the top-left when it can't be exactly centered
    expect(placePattern(findPattern('blinker')!, 2, 4)).toEqual([
      [1, 1, 1, 0],
      [0, 0, 0, 0],
    ])
  })

  it('returns a board of boardSizeFor size', () => {
    const gun = findPattern('gosper-glider-gun')!
    const grid = placePattern(gun, 10, 10)
    expect(grid).toHaveLength(10)
    grid.forEach((row) => expect(row).toHaveLength(40))
    expect(population(grid)).toBe(36)
  })
})
