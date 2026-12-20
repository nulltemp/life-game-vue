<template>
  <v-card class="pa-4 mb-4">
    <v-card-title tag="h1">Conway's Game of Life</v-card-title>
    <v-card-text>
      <div
        class="map"
        role="group"
        aria-label="Board"
        :class="{ 'no-border': isDense }"
        :style="{
          gridTemplateColumns: `repeat(${columns}, 1fr)`,
          maxWidth: `${mapMaxWidth}px`,
        }"
        @pointerdown="startPaint"
        @pointermove="continuePaint"
        @pointerleave="leavePaint"
        @keydown="moveFocus"
        @click="toggleByKeyboard"
        @focusin="onCellFocus"
      >
        <!-- Up to 100×100 cells, so their click/focus handlers are
             delegated to .map instead of being bound on every cell -->
        <template v-for="(dataList, i) in dataMap" :key="i">
          <button
            v-for="(data, j) in dataList"
            :key="j"
            type="button"
            class="box"
            :data-i="i"
            :data-j="j"
            :class="data === 1 ? 'live' : 'death'"
            :aria-pressed="data === 1 ? 'true' : 'false'"
            :aria-label="`Row ${i + 1}, column ${j + 1}`"
            :tabindex="i === focusedCell[0] && j === focusedCell[1] ? 0 : -1"
          ></button>
        </template>
      </div>
      <v-row>
        <v-col cols="12" md="6">
          <v-text-field
            v-model="height"
            label="Height"
            type="number"
            :min="MIN_SIZE"
            :max="MAX_SIZE"
            @change="changeDataMapSize()"
            variant="outlined"
          />
        </v-col>
        <v-col cols="12" md="6">
          <v-text-field
            v-model="width"
            label="Width"
            type="number"
            :min="MIN_SIZE"
            :max="MAX_SIZE"
            @change="changeDataMapSize()"
            variant="outlined"
          />
        </v-col>
      </v-row>
      <v-row>
        <v-col cols="12" sm="8">
          <v-select
            v-model="selectedPatternId"
            :items="patternItems"
            item-title="name"
            item-value="id"
            label="Pattern"
            variant="outlined"
            hide-details
          />
        </v-col>
        <v-col cols="12" sm="4">
          <v-btn
            @click="placeSelectedPattern"
            height="56"
            variant="outlined"
            block
          >
            Place
          </v-btn>
        </v-col>
      </v-row>
      <v-row>
        <v-col cols="12" sm="8">
          <v-textarea
            v-model="rleText"
            label="RLE pattern"
            aria-label="RLE pattern"
            placeholder="x = 3, y = 3, rule = B3/S23&#10;bo$2bo$3o!"
            rows="3"
            variant="outlined"
            spellcheck="false"
            autocomplete="off"
            class="rle-input"
            hide-details
          />
        </v-col>
        <v-col cols="12" sm="4">
          <v-btn @click="loadRle" height="56" variant="outlined" block>
            Load RLE
          </v-btn>
        </v-col>
      </v-row>
      <!-- Always rendered so screen readers pick up the message when it appears -->
      <div class="text-medium-emphasis mt-2" role="status">
        <span v-if="rleMessage" class="rle-message">{{ rleMessage }}</span>
      </div>
      <v-switch
        v-model="wrapEdges"
        label="Wrap edges"
        color="primary"
        hide-details
        class="mb-2"
      />
      <div class="mb-4">
        <div id="interval-slider-label">
          Generation Interval: {{ intervalText }}
        </div>
        <v-slider
          v-model="interval"
          aria-labelledby="interval-slider-label"
          :aria-valuetext="intervalText"
          :min="100"
          :max="1000"
          :step="100"
          thumb-label
        />
      </div>
      <v-btn
        ref="startButton"
        @click="changeStartStatus"
        :color="isStarted ? 'red-darken-2' : 'primary'"
        size="large"
        block
        class="mb-2"
      >
        {{ startButtonMessage }}
      </v-btn>
      <v-row density="compact">
        <v-col cols="6" sm>
          <v-btn @click="stepOnce" size="large" variant="outlined" block>
            Step
          </v-btn>
        </v-col>
        <v-col cols="6" sm>
          <v-btn
            @click="reset"
            :disabled="generation === 0"
            size="large"
            variant="outlined"
            block
          >
            Reset
          </v-btn>
        </v-col>
        <v-col cols="6" sm>
          <v-btn @click="randomize" size="large" variant="outlined" block>
            Random
          </v-btn>
        </v-col>
        <v-col cols="6" sm>
          <v-btn @click="clear" size="large" variant="outlined" block>
            Clear
          </v-btn>
        </v-col>
        <v-col cols="6" sm>
          <v-btn @click="copyLink" size="large" variant="outlined" block>
            Copy link
          </v-btn>
        </v-col>
        <v-col cols="6" sm>
          <v-btn @click="copyRle" size="large" variant="outlined" block>
            Copy RLE
          </v-btn>
        </v-col>
      </v-row>
      <div class="text-center mt-2">Generation: {{ generation }}</div>
      <!-- Always rendered so screen readers pick up the message when it appears -->
      <div class="text-center text-medium-emphasis" role="status">
        <span v-if="isUnchanging" class="unchanging-message">{{
          UNCHANGING_MESSAGE
        }}</span>
      </div>
      <div class="text-center text-medium-emphasis" role="status">
        <span v-if="copyMessage" class="copy-message">{{ copyMessage }}</span>
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  toRaw,
  watch,
  type ComponentPublicInstance,
} from 'vue'
import { isSameGrid, nextGeneration } from '@/utils/life'
import { cellsOnLine, type Cell } from '@/utils/line'
import { findPattern, PATTERNS, placePattern } from '@/utils/patterns'
import { parseRle, toRle } from '@/utils/rle'
import { decodeBoard, encodeBoard, looksLikeShareLink } from '@/utils/share'
import { track } from '@/utils/analytics'
import {
  copyLinkEvent,
  openSharedEvent,
  placePatternEvent,
  startEvent,
} from '@/utils/analyticsEvents'

const dataMap = ref([
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 0, 0, 0],
  [0, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
])

const width = ref(10)
const height = ref(10)
const interval = ref(1000) // in milliseconds
const intervalText = computed(() => `${(interval.value / 1000).toFixed(1)}s`)

const MIN_SIZE = 1
const MAX_SIZE = 100

// Grid columns follow the actual cell data, not the Width input, so the layout
// stays intact while the user is still typing (the grid resizes on change)
const columns = computed(() => dataMap.value[0]?.length ?? MIN_SIZE)
// Cells are square, so shrink the board's width for tall grids to keep the
// whole board within MAP_SIZE x MAP_SIZE pixels
const MAP_SIZE = 500
const mapMaxWidth = computed(
  () =>
    (MAP_SIZE * columns.value) / Math.max(columns.value, dataMap.value.length),
)

// On large grids a 1px border would take up most of each cell, so drop it
// once either side has more than DENSE_SIZE cells
const DENSE_SIZE = 40
const isDense = computed(
  () => Math.max(columns.value, dataMap.value.length) > DENSE_SIZE,
)

// Blank or invalid input keeps the current size: Number('') is 0, which would
// otherwise clamp to MIN_SIZE and discard the cells outside of it
const clampSize = (value: number | string, current: number): number => {
  const size = value === '' ? NaN : Number(value)
  if (!Number.isFinite(size)) {
    return current
  }
  return Math.min(Math.max(Math.trunc(size), MIN_SIZE), MAX_SIZE)
}

// Drag painting: pressing on a cell flips it, and every cell the pointer then
// passes over while still pressed gets that same value, until it is released.
// A single pair of handlers on .map finds the cell under the pointer, so cells
// need no listeners of their own
let paintValue: number | null = null
// The cell painted last. Browsers coalesce pointermove to about one per frame,
// so a fast drag can skip cells; the line from here to the new cell fills them.
// Reset whenever the pointer leaves the board, so coming back in somewhere else
// paints only the cell it comes back on, not a line to where it left (#110)
let lastPaintedCell: Cell | null = null
// The pointer drawing (the one that went down first): a second finger's moves
// and release are ignored, so it neither draws a line between the two fingers
// nor ends the drag (#110)
let paintPointerId: number | null = null

const isPaintPointer = (event: PointerEvent) =>
  paintValue !== null && (event.pointerId ?? null) === paintPointerId

// The cell under the pointer. Touch pointers stay captured by the element they
// went down on, so look it up by position rather than trusting event.target
const cellAt = (event: PointerEvent): [number, number] | null => {
  const hit =
    typeof document.elementFromPoint === 'function'
      ? document.elementFromPoint(event.clientX, event.clientY)
      : null
  return cellOf(hit ?? event.target)
}

const cellOf = (target: EventTarget | null): [number, number] | null => {
  const element = target as HTMLElement | null
  const i = Number(element?.dataset?.i)
  const j = Number(element?.dataset?.j)
  if (!Number.isInteger(i) || !Number.isInteger(j) || !dataMap.value[i]) {
    return null
  }
  return j < dataMap.value[i].length ? [i, j] : null
}

const paintCell = (i: number, j: number, value: number) => {
  if (dataMap.value[i][j] === value) {
    return
  }
  isUnchanging.value = false
  boardChanged()
  dataMap.value[i][j] = value
}

const startPaint = (event: PointerEvent) => {
  // Only the primary button draws (touch and pen report 0 too)
  if (event.button > 0) {
    return
  }
  // While a drag is going on, another finger of a multi-touch (not primary)
  // doesn't draw. A new primary pointer (a mouse is always one) starts over,
  // even if the last drag's release was missed
  if (
    paintValue !== null &&
    !event.isPrimary &&
    (event.pointerId ?? null) !== paintPointerId
  ) {
    return
  }
  const cell = cellAt(event)
  if (!cell) {
    return
  }
  const [i, j] = cell
  paintValue = dataMap.value[i][j] === 1 ? 0 : 1
  paintPointerId = event.pointerId ?? null
  paintCell(i, j, paintValue)
  lastPaintedCell = cell
}

const continuePaint = (event: PointerEvent) => {
  const value = paintValue
  if (value === null || !isPaintPointer(event)) {
    return
  }
  const cell = cellAt(event)
  if (!cell) {
    // Off the board: a touch pointer keeps sending moves to .map (it stays
    // captured), so the next cell on the board starts a new line
    lastPaintedCell = null
    return
  }
  const from = lastPaintedCell ?? cell
  for (const [i, j] of cellsOnLine(from, cell)) {
    // The board may have been resized since the last cell was painted
    if (j < (dataMap.value[i]?.length ?? 0)) {
      paintCell(i, j, value)
    }
  }
  lastPaintedCell = cell
}

// Keyboard: the board is one tab stop (roving tabindex), so a 100x100 grid
// doesn't add 10,000 stops. Arrow keys (and Home/End, Ctrl+Home/End) move
// focus between cells; Enter/Space toggle the focused cell via the button's
// own click. focusCell may point outside the board after a resize, so the
// tabbable cell (focusedCell) is clamped into it
const focusCell = ref<[number, number]>([0, 0])
const focusedCell = computed<[number, number]>(() => [
  Math.min(focusCell.value[0], dataMap.value.length - 1),
  Math.min(focusCell.value[1], columns.value - 1),
])

const moveFocus = (event: KeyboardEvent) => {
  const cell = cellOf(event.target)
  if (!cell) {
    return
  }
  // Holding Enter makes the browser fire the button's click again on every
  // auto-repeated keydown, toggling the cell back and forth; one press should
  // toggle it once (Space clicks on keyup, so it never repeats). Arrow keys
  // and Home/End still repeat (#97)
  if (event.key === 'Enter' && event.repeat) {
    event.preventDefault()
    return
  }
  let [i, j] = cell
  const lastRow = dataMap.value.length - 1
  const lastColumn = columns.value - 1
  switch (event.key) {
    case 'ArrowUp':
      i = Math.max(i - 1, 0)
      break
    case 'ArrowDown':
      i = Math.min(i + 1, lastRow)
      break
    case 'ArrowLeft':
      j = Math.max(j - 1, 0)
      break
    case 'ArrowRight':
      j = Math.min(j + 1, lastColumn)
      break
    case 'Home':
      j = 0
      if (event.ctrlKey) i = 0
      break
    case 'End':
      j = lastColumn
      if (event.ctrlKey) i = lastRow
      break
    default:
      return
  }
  event.preventDefault()
  focusCell.value = [i, j]
  const map = event.currentTarget as HTMLElement
  map.querySelector<HTMLElement>(`[data-i="${i}"][data-j="${j}"]`)?.focus()
}

// Pointer presses already toggled the cell on pointerdown, so only handle
// clicks without a pointer (detail 0): Enter/Space, or a screen reader
// (delegated from .map, so the cell comes from the event target)
const toggleByKeyboard = (event: MouseEvent) => {
  if (event.detail !== 0) {
    return
  }
  const cell = cellOf(event.target)
  if (!cell) {
    return
  }
  const [i, j] = cell
  paintCell(i, j, dataMap.value[i][j] === 1 ? 0 : 1)
}

// Delegated from .map: remember the focused cell for the roving tabindex
const onCellFocus = (event: FocusEvent) => {
  const cell = cellOf(event.target)
  if (cell) {
    focusCell.value = cell
  }
}

// A mouse leaving the board sends no more moves to .map until it comes back
const leavePaint = (event: PointerEvent) => {
  if (isPaintPointer(event)) {
    lastPaintedCell = null
  }
}

// Listen on window so releasing the pointer outside the board also ends it
const endPaint = (event: PointerEvent) => {
  if (!isPaintPointer(event)) {
    return
  }
  paintValue = null
  paintPointerId = null
  lastPaintedCell = null
}
onMounted(() => {
  loadSharedBoard()
  window.addEventListener('pointerup', endPaint)
  window.addEventListener('pointercancel', endPaint)
  window.addEventListener('hashchange', loadSharedBoard)
})
onUnmounted(() => {
  window.removeEventListener('pointerup', endPaint)
  window.removeEventListener('pointercancel', endPaint)
  window.removeEventListener('hashchange', loadSharedBoard)
})

const changeDataMapSize = () => {
  isUnchanging.value = false
  width.value = clampSize(width.value, dataMap.value[0].length)
  height.value = clampSize(height.value, dataMap.value.length)

  // A resize changes the board (cells may be cut off), so pause a running
  // simulation and restart the count like Random and Clear do; committing the
  // same size (or just focusing the field) keeps both (and the copied link,
  // which still matches)
  if (
    width.value !== dataMap.value[0].length ||
    height.value !== dataMap.value.length
  ) {
    stopStatus()
    generation.value = 0
    boardChanged()
  }

  if (width.value !== dataMap.value[0].length) {
    for (let i = 0; i < dataMap.value.length; i++) {
      if (width.value < dataMap.value[i].length) {
        dataMap.value[i].length = width.value
      } else {
        const prevWidth = dataMap.value[i].length
        dataMap.value[i].length = width.value
        for (let j = prevWidth; j < width.value; j++) {
          dataMap.value[i][j] = 0
        }
      }
    }
  }
  if (height.value !== dataMap.value.length) {
    if (height.value < dataMap.value.length) {
      dataMap.value.length = height.value
    } else {
      const prevHeight = dataMap.value.length
      dataMap.value.length = height.value
      for (let i = prevHeight; i < height.value; i++) {
        dataMap.value[i] = []
        for (let j = 0; j < width.value; j++) {
          dataMap.value[i][j] = 0
        }
      }
    }
  }
}

const isStarted = ref(false)
const startButtonMessage = computed(() => (isStarted.value ? 'Stop' : 'Start'))
const generation = ref(0)
// Shown when Start/Step found (or a running simulation reached) a board whose
// next generation is the same; cleared whenever the board is edited
const UNCHANGING_MESSAGE = 'The board is no longer changing.'
const isUnchanging = ref(false)
let timerId: ReturnType<typeof setTimeout> | null = null

// Wrap edges: the board becomes a torus (see countNeighbors in
// src/utils/life.ts). step() reads it every generation, so switching it while
// running applies to the next generation without touching the timer. It isn't
// a board change, but whether the board still changes may differ, so the
// "no longer changing" message goes away. Share links carry it (`&wrap=1`,
// see src/utils/share.ts), so a link copied before switching no longer
// matches (the message goes), and a hash in the address bar (which always
// matches the board: see clearShareHash) gets its `wrap` rewritten, so a
// reload keeps both the board and the setting
const wrapEdges = ref(false)
watch(wrapEdges, (wrap) => {
  isUnchanging.value = false
  const shared = decodeBoard(window.location.hash)
  if (shared && shared.wrap !== wrap) {
    copyMessage.value = ''
    window.history.replaceState(
      window.history.state,
      '',
      `#${encodeBoard(shared.grid, wrap)}`,
    )
  }
})

// Advances one generation. Returns false (and leaves the board and counter
// as they are) if the board no longer changes (all dead or only still lifes)
// The next generation and whether it equals the current board, computed on
// the raw arrays: reading 10,000 cells and their neighbors through the
// reactive proxy (and tracking each read) is much slower (#8, #86)
const peekNextGeneration = () => {
  const current = toRaw(dataMap.value)
  const next = nextGeneration(current, wrapEdges.value)
  return { next, unchanged: isSameGrid(next, current) }
}

// The board at generation 0, kept when the first generation is advanced from
// it (Start or Step), so Reset can bring it back (#100). Every way back to
// generation 0 (an edit there, Random, Clear, Place, a resize, a shared link,
// Reset itself) means the next step from 0 takes a new copy, so it never
// needs clearing; Reset is only enabled while generation > 0
let initialBoard: number[][] | null = null

const step = (): boolean => {
  const { next, unchanged } = peekNextGeneration()
  if (unchanged) {
    isUnchanging.value = true
    return false
  }
  if (generation.value === 0) {
    initialBoard = toRaw(dataMap.value).map((row) => [...row])
  }
  isUnchanging.value = false
  boardChanged()
  dataMap.value = next
  generation.value++
  return true
}

const update = () => {
  if (!step()) {
    stopStatus()
    return
  }
  timerId = setTimeout(update, interval.value)
}

// Moving the Generation Interval slider while running reschedules the pending
// generation with the new interval, instead of waiting out the old one
watch(interval, () => {
  if (!isStarted.value || timerId === null) {
    return
  }
  clearTimeout(timerId)
  timerId = setTimeout(update, interval.value)
})

const changeStartStatus = () => {
  isStarted.value = !isStarted.value
  if (timerId !== null) {
    clearTimeout(timerId)
    timerId = null
  }
  if (!isStarted.value) {
    return
  }
  // The first generation comes after one interval too, like every later one.
  // A board that wouldn't change stops at once, so Start still shows why
  // nothing happens instead of waiting out the interval first
  if (peekNextGeneration().unchanged) {
    isUnchanging.value = true
    stopStatus()
    return
  }
  timerId = setTimeout(update, interval.value)
  // Only a Start that really runs the simulation is counted (#94)
  track(
    startEvent({
      width: columns.value,
      height: dataMap.value.length,
      wrap: wrapEdges.value,
    }),
  )
}

const stopStatus = () => {
  if (timerId !== null) {
    clearTimeout(timerId)
    timerId = null
  }
  isStarted.value = false
}

// Step button: pause a running simulation, then advance exactly one generation
const stepOnce = () => {
  stopStatus()
  step()
}

// Reset button: pause a running simulation and go back to the board the
// first generation was advanced from, at generation 0. Wrap edges stays as
// it is. The button is disabled at generation 0, which would drop keyboard
// focus to the page, so focus moves to Start, the likely next action
const startButton = ref<ComponentPublicInstance | null>(null)
const reset = () => {
  if (generation.value === 0 || !initialBoard) {
    return
  }
  stopStatus()
  isUnchanging.value = false
  boardChanged()
  const board = initialBoard.map((row) => [...row])
  dataMap.value = board
  height.value = board.length
  width.value = board[0].length
  generation.value = 0
  ;(startButton.value?.$el as HTMLElement | undefined)?.focus()
}

// Stop the self-rescheduling timer so it doesn't keep running after unmount
onUnmounted(() => stopStatus())

const randomize = () => {
  stopStatus()
  isUnchanging.value = false
  boardChanged()
  for (let i = 0; i < dataMap.value.length; i++) {
    for (let j = 0; j < dataMap.value[i].length; j++) {
      dataMap.value[i][j] = Math.random() < 0.5 ? 1 : 0
    }
  }
  generation.value = 0
}

const clear = () => {
  stopStatus()
  isUnchanging.value = false
  boardChanged()
  for (let i = 0; i < dataMap.value.length; i++) {
    for (let j = 0; j < dataMap.value[i].length; j++) {
      dataMap.value[i][j] = 0
    }
  }
  generation.value = 0
}

// Presets: placing one clears the board and puts the pattern in the middle,
// like Clear followed by drawing it. A board too small for the pattern grows
// to fit it with a small margin (see boardSizeFor in src/utils/patterns.ts);
// a larger board keeps its size
const patternItems = [...PATTERNS]
const selectedPatternId = ref(PATTERNS[0].id)

const placeSelectedPattern = () => {
  const pattern = findPattern(selectedPatternId.value)
  if (!pattern) {
    return
  }
  stopStatus()
  isUnchanging.value = false
  boardChanged()
  const board = placePattern(pattern, dataMap.value.length, columns.value)
  dataMap.value = board
  height.value = board.length
  width.value = board[0].length
  generation.value = 0
  track(placePatternEvent(pattern.id))
}

// RLE (#101): a pattern pasted in the RLE field is placed like a preset
// (cleared board, centered, the board grown to fit it), and Copy RLE copies
// the board's live cells as RLE for other simulators (see src/utils/rle.ts).
// Nothing about either is sent to analytics
const rleText = ref('')
// Announced in a role="status" line under the field: what was loaded, or why
// the text couldn't be; cleared when the text changes and whenever the board
// changes (boardChanged, or a shared board loaded), so it never describes a
// board that is no longer on screen (#111). loadRle sets it after
// boardChanged, so the message about the pattern just loaded stays
const rleMessage = ref('')
watch(rleText, () => {
  rleMessage.value = ''
})

const loadRle = () => {
  const result = parseRle(rleText.value)
  if (!result.ok) {
    rleMessage.value = `Couldn't load the pattern: ${result.reason}`
    return
  }
  const { pattern } = result
  stopStatus()
  isUnchanging.value = false
  boardChanged()
  const board = placePattern(pattern, dataMap.value.length, columns.value)
  dataMap.value = board
  height.value = board.length
  width.value = board[0].length
  generation.value = 0
  rleMessage.value = `Loaded a ${pattern.rows[0].length}×${pattern.rows.length} pattern.`
}

// Sharing: a link to the current board carries it and the Wrap edges setting
// in the URL hash (see src/utils/share.ts). Opening such a link loads that
// board and setting instead of the glider. A hash that looks like a share link
// but can't be read (cut off in a chat, mistyped) leaves the board as it is,
// says so in the copy message's status line and is dropped from the address
// bar, so the broken link isn't passed on; any other hash is ignored (#105).
// Opening one in a tab already on this page only changes the hash (no
// reload), so this also runs on hashchange (copyLink's replaceState doesn't
// fire it)
const loadSharedBoard = () => {
  const shared = decodeBoard(window.location.hash)
  if (!shared) {
    if (looksLikeShareLink(window.location.hash)) {
      copyMessage.value = BROKEN_LINK_MESSAGE
      clearShareHash()
    }
    return
  }
  const board = shared.grid
  stopStatus()
  // A link without `wrap` (or from before it existed) means off
  wrapEdges.value = shared.wrap
  isUnchanging.value = false
  copyMessage.value = ''
  rleMessage.value = ''
  dataMap.value = board
  height.value = board.length
  width.value = board[0].length
  generation.value = 0
  track(
    openSharedEvent({
      width: board[0].length,
      height: board.length,
      wrap: shared.wrap,
    }),
  )
}

// Announced in a role="status" line; cleared whenever the board changes
const copyMessage = ref('')
const BROKEN_LINK_MESSAGE =
  "This link's board couldn't be read; it may have been cut off."

// Once the board differs from the one in the hash (a shared link, or Copy
// link), drop the hash, so a reload or the address bar never brings back the
// old board as if it were the current one (replaceState doesn't fire
// hashchange). A reload then starts from the glider again
const clearShareHash = () => {
  if (!window.location.hash) {
    return
  }
  const { pathname, search } = window.location
  window.history.replaceState(window.history.state, '', pathname + search)
}

// Every edit, step, Random and Clear: the copied link no longer matches
const boardChanged = () => {
  copyMessage.value = ''
  rleMessage.value = ''
  clearShareHash()
}

const copyLink = async () => {
  // Share the board as it is now and keep it there: a running simulation
  // would otherwise change it at the next generation, clearing the message
  // and the hash (boardChanged) and moving on from the board that was shared
  stopStatus()
  const hash = encodeBoard(dataMap.value, wrapEdges.value)
  const { origin, pathname, search } = window.location
  const url = `${origin}${pathname}${search}#${hash}`
  // Keep the address bar in sync too, so a reload keeps the board (until it
  // changes: see clearShareHash)
  window.history.replaceState(window.history.state, '', `#${hash}`)
  try {
    await navigator.clipboard.writeText(url)
    copyMessage.value = 'Link copied to the clipboard.'
    track(copyLinkEvent(true))
  } catch {
    copyMessage.value = "Couldn't copy the link; it is in the address bar."
    track(copyLinkEvent(false))
  }
}

// Copy RLE: like Copy link, pause first so the copied pattern is the board
// on screen. Its message shares Copy link's status line, cleared the same way
// when the board changes. If the clipboard refuses, the RLE goes into the
// RLE field instead, so it can still be copied by hand
const copyRle = async () => {
  stopStatus()
  const rle = toRle(dataMap.value)
  try {
    await navigator.clipboard.writeText(rle)
    copyMessage.value = 'RLE copied to the clipboard.'
  } catch {
    rleText.value = rle
    copyMessage.value = "Couldn't copy the RLE; it is in the RLE pattern field."
  }
}
</script>

<style scoped>
.map {
  display: grid;
  /* Dragging on the board draws instead of scrolling the page */
  touch-action: none;
  user-select: none;
  gap: 0px;
  margin: 0 auto 24px;
  /* The board's edge, always visible: dead cells are the card's color, so
     without it a dense board (no-border) with no live cells can't be seen at
     all (#78). An outline, unlike a border, doesn't change the cells' size */
  outline: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.box {
  /* Reset the button's own look: a cell is just a colored square */
  appearance: none;
  display: block;
  width: 100%;
  padding: 0;
  margin: 0;
  /* Theme colors, so the board follows the light/dark theme like the rest of the UI */
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  aspect-ratio: 1;
  cursor: pointer;
}

.no-border .box {
  border: none;
}

.box:focus-visible {
  outline: 2px solid rgb(var(--v-theme-on-surface));
  outline-offset: -2px;
  position: relative;
  z-index: 1;
}

/* Only on devices that really hover: on touch, :hover sticks after a tap */
@media (hover: hover) {
  .box:hover {
    opacity: 0.8;
  }
}

.live {
  background: rgb(var(--v-theme-primary));
}

.death {
  background: rgb(var(--v-theme-surface));
}

.rle-input :deep(textarea) {
  font-family: monospace;
}
</style>
