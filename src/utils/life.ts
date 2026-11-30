export type Grid = number[][]

// The distinct indexes next to (and including) `index` along an axis of
// `size` cells. With `wrap`, the axis is a ring: the first and last indexes are
// next to each other. On a ring shorter than 3 cells, two offsets reach the
// same cell, which is only listed once
const nearIndexes = (index: number, size: number, wrap: boolean): number[] => {
  const indexes: number[] = []
  for (let k = index - 1; k <= index + 1; k++) {
    const near = wrap ? (k + size) % size : k
    if (near >= 0 && near < size && !indexes.includes(near)) {
      indexes.push(near)
    }
  }
  return indexes
}

// Counts live cells among the 8 neighbors of (i, j). Without `wrap`, cells
// outside the grid are treated as dead. With `wrap`, the grid is a torus: the
// top row is next to the bottom row and the left column to the right column.
// On a torus narrower or shorter than 3 cells, a cell reached through two
// offsets (or the cell itself) is counted once at most (the cell itself never):
// on 1x1 a cell has no neighbors, on 2x2 the other three cells
export const countNeighbors = (
  grid: Grid,
  i: number,
  j: number,
  wrap = false,
): number => {
  const rows = nearIndexes(i, grid.length, wrap)
  const columns = nearIndexes(j, grid[i].length, wrap)
  let count = 0
  for (const k of rows) {
    for (const l of columns) {
      if (k !== i || l !== j) {
        count += grid[k][l]
      }
    }
  }
  return count
}

// Returns the next generation as a new grid; the input grid is not modified.
// `wrap` makes the grid a torus (see countNeighbors)
export const nextGeneration = (grid: Grid, wrap = false): Grid =>
  grid.map((row, i) =>
    row.map((cell, j) => {
      const lifeCount = countNeighbors(grid, i, j, wrap)
      if (cell === 1) {
        return lifeCount === 2 || lifeCount === 3 ? 1 : 0
      }
      return lifeCount === 3 ? 1 : 0
    }),
  )

// Returns true if both grids have the same size and the same cell values.
export const isSameGrid = (a: Grid, b: Grid): boolean =>
  a.length === b.length &&
  a.every(
    (row, i) =>
      row.length === b[i].length && row.every((cell, j) => cell === b[i][j]),
  )
