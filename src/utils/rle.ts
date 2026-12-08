import type { Grid } from './life'
import { MAX_BOARD_SIZE, type Pattern } from './patterns'

// RLE (run length encoded) patterns, the format LifeWiki and Golly use (#101):
//
//   #N Glider             <- `#` lines are comments
//   x = 3, y = 3, rule = B3/S23
//   bo$2bo$3o!
//
// `b` is a dead cell, `o` a live one, `$` ends a row, a number in front of
// any of them repeats it, and `!` ends the pattern. Whitespace and line
// breaks between items are ignored.

export type RleResult =
  { ok: true; pattern: Pattern } | { ok: false; reason: string }

// Conway's Life written as B3/S23 or, in the older notation, 23/3 (survival
// first). Other rules would play differently from this board, so they are
// rejected rather than silently run as Life
const LIFE_RULES = ['b3/s23', 's23/b3', '23/3']

const HEADER = /^x\s*=\s*(\d+)\s*,\s*y\s*=\s*(\d+)\s*(?:,\s*rule\s*=\s*(.*))?$/i

const fail = (reason: string): RleResult => ({ ok: false, reason })

// Reads an RLE pattern into a Pattern (rows of `O`/`.`, like the presets), so
// it can be placed with boardSizeFor/placePattern. The header line is
// optional (some sites hand out just the body); without it the size is the
// body's. Only the two-state letters `b` and `o` are read: any other letter
// (multi-state rules' `A`, `B`, ...) is rejected, since this board only has
// dead and live cells. Text after `!` is ignored, and a missing `!` ends the
// pattern at the end of the text
export const parseRle = (text: string): RleResult => {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
  if (lines.length === 0) {
    return fail('Paste an RLE pattern first.')
  }

  let header: { width: number; height: number } | null = null
  const headerMatch = HEADER.exec(lines[0])
  if (headerMatch) {
    lines.shift()
    const width = Number(headerMatch[1])
    const height = Number(headerMatch[2])
    const rule = headerMatch[3]?.replace(/\s+/g, '').toLowerCase()
    if (rule !== undefined && !LIFE_RULES.includes(rule)) {
      return fail(
        `Only Conway's Life (B3/S23) is supported; this pattern's rule is ${headerMatch[3].trim()}.`,
      )
    }
    if (width < 1 || height < 1) {
      return fail('The pattern is empty (x or y is 0).')
    }
    if (width > MAX_BOARD_SIZE || height > MAX_BOARD_SIZE) {
      return fail(
        `The pattern is ${width}×${height}; the board holds at most ${MAX_BOARD_SIZE}×${MAX_BOARD_SIZE}.`,
      )
    }
    header = { width, height }
  } else if (/^x\s*=/i.test(lines[0])) {
    return fail('The header line should look like "x = 3, y = 3".')
  }

  // Never let a row or the row count grow past what could be placed, so a
  // huge run count can't build a huge array before it is rejected
  const maxWidth = header?.width ?? MAX_BOARD_SIZE
  const maxHeight = header?.height ?? MAX_BOARD_SIZE
  const tooLarge = () =>
    fail(
      header
        ? `The pattern is larger than its header says (x = ${header.width}, y = ${header.height}).`
        : `The pattern is larger than the board (at most ${MAX_BOARD_SIZE}×${MAX_BOARD_SIZE}).`,
    )

  const rows: string[] = ['']
  let count = ''
  const body = lines.join('')
  for (const char of body) {
    if (char === '!') {
      break
    }
    if (/\s/.test(char)) {
      continue
    }
    if (/[0-9]/.test(char)) {
      count += char
      continue
    }
    const run = count === '' ? 1 : Number(count)
    count = ''
    if (run < 1) {
      return fail('A run count must be at least 1.')
    }
    if (char === 'b' || char === 'o') {
      const row = rows.length - 1
      if (rows[row].length + run > maxWidth) {
        return tooLarge()
      }
      rows[row] += (char === 'o' ? 'O' : '.').repeat(run)
    } else if (char === '$') {
      if (rows.length + run > maxHeight + 1) {
        return tooLarge()
      }
      for (let k = 0; k < run; k++) {
        rows.push('')
      }
    } else {
      return fail(
        `Unexpected character "${char}" in the pattern (only b, o, $, digits and ! are read).`,
      )
    }
  }
  if (count !== '') {
    return fail(`The run count ${count} is not followed by b, o or $.`)
  }
  // A trailing `$` before `!` ends the last row without starting a new one
  if (rows.length > 1 && rows[rows.length - 1] === '') {
    rows.pop()
  }
  if (rows.length > maxHeight) {
    return tooLarge()
  }

  const width = header?.width ?? Math.max(...rows.map((row) => row.length))
  const height = header?.height ?? rows.length
  if (width < 1) {
    return fail('The pattern has no cells.')
  }
  const padded = Array.from({ length: height }, (_, i) =>
    (rows[i] ?? '').padEnd(width, '.'),
  )
  return { ok: true, pattern: { id: 'rle', name: 'RLE pattern', rows: padded } }
}

// Lines of RLE output are kept to at most this many characters, as the
// format asks (and Golly writes)
export const RLE_LINE_LENGTH = 70

// The live cells of `grid` as RLE: only the smallest rectangle holding them
// (with a `x = W, y = H, rule = B3/S23` header), dead cells at the end of a
// row left out, empty rows merged into the `$` count, and lines wrapped at
// RLE_LINE_LENGTH without splitting an item. A board with no live cells is
// `x = 0, y = 0` with an empty body, like Golly writes it
export const toRle = (grid: Grid): string => {
  let top = Infinity
  let bottom = -1
  let left = Infinity
  let right = -1
  grid.forEach((row, i) =>
    row.forEach((cell, j) => {
      if (cell === 1) {
        top = Math.min(top, i)
        bottom = Math.max(bottom, i)
        left = Math.min(left, j)
        right = Math.max(right, j)
      }
    }),
  )
  if (bottom < 0) {
    return 'x = 0, y = 0, rule = B3/S23\n!\n'
  }

  const item = (run: number, tag: string) => (run > 1 ? `${run}${tag}` : tag)
  const items: string[] = []
  let pendingRows = 0
  for (let i = top; i <= bottom; i++) {
    if (i > top) {
      pendingRows++
    }
    const cells = grid[i].slice(left, right + 1)
    const last = cells.lastIndexOf(1)
    if (last < 0) {
      continue
    }
    if (pendingRows > 0) {
      items.push(item(pendingRows, '$'))
      pendingRows = 0
    }
    let j = 0
    while (j <= last) {
      const value = cells[j]
      let run = 1
      while (j + run <= last && cells[j + run] === value) {
        run++
      }
      items.push(item(run, value === 1 ? 'o' : 'b'))
      j += run
    }
  }
  items.push('!')

  const lines: string[] = []
  let line = ''
  for (const next of items) {
    if (line.length + next.length > RLE_LINE_LENGTH) {
      lines.push(line)
      line = ''
    }
    line += next
  }
  lines.push(line)
  const header = `x = ${right - left + 1}, y = ${bottom - top + 1}, rule = B3/S23`
  return `${header}\n${lines.join('\n')}\n`
}
