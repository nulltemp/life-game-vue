// GA4 events for what the board is used for (#94), built by pure functions so
// they can be tested; src/utils/analytics.ts's track() sends them. The GA4
// property is shared with nulltemp.com and its other sites, so every event name
// starts with `lg_`. Only numbers and fixed values are sent: never the board's
// cells or a share link's hash
export type AnalyticsParams = Record<string, string | number | boolean>

export interface AnalyticsEvent {
  name: string
  params: AnalyticsParams
}

export interface BoardSettings {
  width: number
  height: number
  wrap: boolean
}

const boardParams = ({ width, height, wrap }: BoardSettings) => ({
  width,
  height,
  wrap,
})

// Start began running the simulation (not Stop, and not a Start on a board
// that no longer changes, which stops at once)
export const startEvent = (board: BoardSettings): AnalyticsEvent => ({
  name: 'lg_start',
  params: boardParams(board),
})

// A preset was placed with Place; `pattern` is its fixed id from PATTERNS
export const placePatternEvent = (patternId: string): AnalyticsEvent => ({
  name: 'lg_place_pattern',
  params: { pattern: patternId },
})

// Copy link was pressed; `success` is whether the clipboard took the URL
export const copyLinkEvent = (success: boolean): AnalyticsEvent => ({
  name: 'lg_copy_link',
  params: { success },
})

// A board was loaded from a share link (on load or on hashchange); only its
// size and the Wrap edges setting, not the cells
export const openSharedEvent = (board: BoardSettings): AnalyticsEvent => ({
  name: 'lg_open_shared',
  params: boardParams(board),
})
