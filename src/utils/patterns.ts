import type { Grid } from './life'

// Preset patterns that can be placed on the board. Each is drawn as rows of
// `O` (alive) and `.` (dead), all of the same length.
export interface Pattern {
  id: string
  name: string
  rows: string[]
}

export const PATTERNS: readonly Pattern[] = [
  { id: 'glider', name: 'Glider', rows: ['.O.', '..O', 'OOO'] },
  { id: 'blinker', name: 'Blinker', rows: ['OOO'] },
  { id: 'toad', name: 'Toad', rows: ['.OOO', 'OOO.'] },
  { id: 'beacon', name: 'Beacon', rows: ['OO..', 'OO..', '..OO', '..OO'] },
  {
    id: 'pulsar',
    name: 'Pulsar',
    rows: [
      '..OOO...OOO..',
      '.............',
      'O....O.O....O',
      'O....O.O....O',
      'O....O.O....O',
      '..OOO...OOO..',
      '.............',
      '..OOO...OOO..',
      'O....O.O....O',
      'O....O.O....O',
      'O....O.O....O',
      '.............',
      '..OOO...OOO..',
    ],
  },
  {
    id: 'lwss',
    name: 'Lightweight spaceship',
    rows: ['.O..O', 'O....', 'O...O', 'OOOO.'],
  },
  { id: 'r-pentomino', name: 'R-pentomino', rows: ['.OO', 'OO.', '.O.'] },
  {
    id: 'gosper-glider-gun',
    name: 'Gosper glider gun',
    rows: [
      '........................O...........',
      '......................O.O...........',
      '............OO......OO............OO',
      '...........O...O....OO............OO',
      'OO........O.....O...OO..............',
      'OO........O...O.OO....O.O...........',
      '..........O.....O.......O...........',
      '...........O...O....................',
      '............OO......................',
    ],
  },
]

export const findPattern = (id: string): Pattern | undefined =>
  PATTERNS.find((pattern) => pattern.id === id)

export const patternHeight = (pattern: Pattern): number => pattern.rows.length
export const patternWidth = (pattern: Pattern): number =>
  pattern.rows[0]?.length ?? 0

// Dead cells kept around a placed pattern when the board has to grow for it,
// so it doesn't start out touching the edge
export const PATTERN_MARGIN = 2
export const MAX_BOARD_SIZE = 100

// The board size for placing `pattern` on a `height` x `width` board: the
// board is kept if the pattern fits, otherwise each side that is too small
// grows to the pattern plus PATTERN_MARGIN on both sides (at most
// MAX_BOARD_SIZE; every preset fits within that). The board never shrinks
export const boardSizeFor = (
  pattern: Pattern,
  height: number,
  width: number,
): { height: number; width: number } => {
  const fit = (size: number, needed: number) =>
    size >= needed
      ? size
      : Math.min(needed + PATTERN_MARGIN * 2, MAX_BOARD_SIZE)
  return {
    height: fit(height, patternHeight(pattern)),
    width: fit(width, patternWidth(pattern)),
  }
}

// A new board of boardSizeFor's size with only `pattern` on it, centered
// (rounded towards the top-left). Cells that don't fit are dropped
export const placePattern = (
  pattern: Pattern,
  height: number,
  width: number,
): Grid => {
  const size = boardSizeFor(pattern, height, width)
  const top = Math.floor((size.height - patternHeight(pattern)) / 2)
  const left = Math.floor((size.width - patternWidth(pattern)) / 2)
  const grid: Grid = Array.from({ length: size.height }, () =>
    new Array<number>(size.width).fill(0),
  )
  pattern.rows.forEach((row, i) => {
    for (let j = 0; j < row.length; j++) {
      const y = top + i
      const x = left + j
      if (
        row[j] === 'O' &&
        y >= 0 &&
        y < size.height &&
        x >= 0 &&
        x < size.width
      ) {
        grid[y][x] = 1
      }
    }
  })
  return grid
}
