import { describe, it, expect } from 'vitest'
import { countNeighbors, isSameGrid, nextGeneration } from '@/utils/life'

describe('countNeighbors', () => {
  it('does not count the cell itself', () => {
    const grid = [
      [0, 0, 0],
      [0, 1, 0],
      [0, 0, 0],
    ]
    expect(countNeighbors(grid, 1, 1)).toBe(0)
  })

  it('counts all 8 neighbors', () => {
    const grid = [
      [1, 1, 1],
      [1, 0, 1],
      [1, 1, 1],
    ]
    expect(countNeighbors(grid, 1, 1)).toBe(8)
  })

  it('treats cells outside the grid as dead', () => {
    const grid = [
      [1, 1],
      [1, 1],
    ]
    expect(countNeighbors(grid, 0, 0)).toBe(3)
    expect(countNeighbors(grid, 1, 1)).toBe(3)
  })
})

describe('nextGeneration', () => {
  it('keeps a block (still life) unchanged', () => {
    const block = [
      [0, 0, 0, 0],
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
    ]
    expect(nextGeneration(block)).toEqual(block)
  })

  it('oscillates a blinker with period 2', () => {
    const horizontal = [
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ]
    const vertical = [
      [0, 1, 0],
      [0, 1, 0],
      [0, 1, 0],
    ]
    expect(nextGeneration(horizontal)).toEqual(vertical)
    expect(nextGeneration(vertical)).toEqual(horizontal)
  })

  it('kills a cell by underpopulation and overpopulation', () => {
    expect(nextGeneration([[1]])).toEqual([[0]])
    const crowded = [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ]
    expect(nextGeneration(crowded)).toEqual([
      [1, 0, 1],
      [0, 0, 0],
      [1, 0, 1],
    ])
  })

  it('moves a glider one cell diagonally after 4 generations', () => {
    let grid = [
      [0, 1, 0, 0, 0],
      [0, 0, 1, 0, 0],
      [1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ]
    for (let n = 0; n < 4; n++) {
      grid = nextGeneration(grid)
    }
    expect(grid).toEqual([
      [0, 0, 0, 0, 0],
      [0, 0, 1, 0, 0],
      [0, 0, 0, 1, 0],
      [0, 1, 1, 1, 0],
      [0, 0, 0, 0, 0],
    ])
  })

  it('does not mutate the input grid', () => {
    const grid = [
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ]
    const copy = grid.map((row) => [...row])
    nextGeneration(grid)
    expect(grid).toEqual(copy)
  })
})

describe('isSameGrid', () => {
  it('returns true for grids with the same cells', () => {
    const grid = [
      [0, 1],
      [1, 0],
    ]
    expect(
      isSameGrid(
        grid,
        grid.map((row) => [...row]),
      ),
    ).toBe(true)
  })

  it('returns false when a cell differs', () => {
    expect(
      isSameGrid(
        [
          [0, 1],
          [1, 0],
        ],
        [
          [0, 1],
          [1, 1],
        ],
      ),
    ).toBe(false)
  })

  it('returns false when the sizes differ', () => {
    expect(isSameGrid([[0, 0]], [[0, 0, 0]])).toBe(false)
    expect(
      isSameGrid(
        [[0, 0]],
        [
          [0, 0],
          [0, 0],
        ],
      ),
    ).toBe(false)
  })

  it('detects a still life but not an oscillator', () => {
    const block = [
      [0, 0, 0, 0],
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
    ]
    const blinker = [
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ]
    expect(isSameGrid(nextGeneration(block), block)).toBe(true)
    expect(isSameGrid(nextGeneration(blinker), blinker)).toBe(false)
  })
})

describe('wrapping edges (torus)', () => {
  it('counts cells across the opposite edges and corners', () => {
    const grid = [
      [0, 0, 0, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [1, 0, 0, 1],
    ]
    // Without wrapping (0, 0) sees none of them
    expect(countNeighbors(grid, 0, 0)).toBe(0)
    // Left of (0, 0) is (0, 3), above it (3, 0), up-left the corner (3, 3)
    expect(countNeighbors(grid, 0, 0, true)).toBe(3)
  })

  it('counts each cell at most once on grids smaller than 3x3', () => {
    expect(countNeighbors([[1]], 0, 0, true)).toBe(0)
    const full2x2 = [
      [1, 1],
      [1, 1],
    ]
    expect(countNeighbors(full2x2, 0, 0, true)).toBe(3)
    expect(countNeighbors(full2x2, 1, 1, true)).toBe(3)
    // One row: only the left and right neighbors, once each
    expect(countNeighbors([[1, 1, 1, 1]], 0, 0, true)).toBe(2)
    expect(countNeighbors([[1, 1]], 0, 0, true)).toBe(1)
    // A 1x1 live cell has no neighbors, so it dies
    expect(nextGeneration([[1]], true)).toEqual([[0]])
    // A full 2x2 board is a block either way
    expect(nextGeneration(full2x2, true)).toEqual(full2x2)
  })

  it('keeps a blinker oscillating across an edge', () => {
    // Horizontal blinker centered on column 0: cells at columns 4, 0 and 1
    const blinker = [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [1, 1, 0, 0, 1],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ]
    const vertical = [
      [0, 0, 0, 0, 0],
      [1, 0, 0, 0, 0],
      [1, 0, 0, 0, 0],
      [1, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ]
    expect(nextGeneration(blinker, true)).toEqual(vertical)
    expect(nextGeneration(vertical, true)).toEqual(blinker)
    // Without wrapping, the cell beyond the edge is missing and it dies out
    expect(nextGeneration(nextGeneration(blinker))).not.toEqual(blinker)
  })

  it('brings a glider back to where it started after crossing the edges', () => {
    // A glider moves one cell down and right every 4 generations, so on an
    // 8x8 torus it is back after 32
    const glider = Array.from({ length: 8 }, () => new Array(8).fill(0))
    glider[0][1] = 1
    glider[1][2] = 1
    glider[2][0] = glider[2][1] = glider[2][2] = 1
    let grid = glider
    for (let n = 0; n < 32; n++) {
      grid = nextGeneration(grid, true)
      expect(grid.flat().filter((cell) => cell === 1)).toHaveLength(5)
    }
    expect(grid).toEqual(glider)

    // Without wrapping it turns into a block in the corner
    grid = glider
    for (let n = 0; n < 32; n++) {
      grid = nextGeneration(grid)
    }
    expect(grid).not.toEqual(glider)
    expect(grid[6].slice(6)).toEqual([1, 1])
    expect(grid[7].slice(6)).toEqual([1, 1])
  })

  it('does not modify the input grid', () => {
    const grid = [
      [1, 1, 1],
      [0, 0, 0],
      [0, 0, 0],
    ]
    const copy = grid.map((row) => [...row])
    nextGeneration(grid, true)
    expect(grid).toEqual(copy)
  })
})
