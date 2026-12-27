https://life-game-vue.nulltemp.com/

# Conway's Game of Life - Vue.js Implementation

A modern implementation of Conway's Game of Life using Vue 3, Vuetify, and TypeScript. This interactive web application allows users to simulate the classic cellular automaton with a clean, responsive interface.

## Features

- **Interactive Grid**: Click cells to toggle their state (alive/dead), or drag to draw/erase several at once
- **Keyboard Support**: Tab to the board, move between cells with the arrow keys (Home/End, Ctrl+Home/End for the corners), and toggle a cell with Enter or Space
- **Dynamic Resizing**: Adjust grid height and width (up to 100 × 100; resizing pauses a running simulation)
- **Simulation Controls**: Start/Stop the evolution with a customizable generation interval, or Step one generation at a time
- **Reset**: Go back to the board the simulation started from (generation 0) to tweak it and run it again
- **Random / Clear**: Fill the board randomly or start over with an empty one
- **Preset Patterns**: Place a glider, pulsar, Gosper glider gun and other classic patterns in the middle of the board (growing it if needed)
- **RLE Import/Export**: Paste a pattern in RLE format (as LifeWiki and Golly hand them out; Conway's Life B3/S23 only, up to 100 × 100) to place it in the middle of the board, or copy the board's live cells as RLE for other simulators
- **Wrap Edges**: Optionally join the opposite edges (a torus), so gliders and spaceships come back instead of breaking up at the edge
- **Share Link**: Copy a link that carries the current board and the Wrap edges setting in its URL hash (pausing a running simulation), and open it to get them back
- **Auto-Stop**: The simulation stops by itself once the board stops changing, with a message saying so
- **Light/Dark Theme**: The board follows the system's light/dark theme
- **Responsive Design**: Built with Vuetify for a modern Material Design UI
- **TypeScript Support**: Full type safety with Vue 3 Composition API
- **Testing Suite**: Unit tests with Vitest and E2E tests with Cypress

## How to Play

- Click a cell to toggle it between alive (blue) and dead, or drag across the board to draw (starting on a live cell erases instead). The board's colors follow the light/dark theme.
- With the keyboard, Tab to the board, move between cells with the arrow keys (Home/End, Ctrl+Home/End for the corners), and press Enter or Space to toggle a cell.
- Use Random to fill the board, or Clear to start over.
- Choose a pattern (glider, blinker, toad, beacon, pulsar, lightweight spaceship, R-pentomino or Gosper glider gun) and press Place to clear the board and put it in the middle; a board too small for it grows to fit (the pattern plus a 2-cell margin, at most 100 × 100). This resets the generation counter and pauses a running simulation.
- Paste a pattern in RLE format (e.g. `x = 3, y = 3, rule = B3/S23` followed by `bo$2bo$3o!`) into the RLE pattern field and press Load RLE to place it in the middle like a preset (the board grows to fit it; only Conway's Life, B3/S23, up to 100 × 100). An invalid pattern is reported under the field and leaves the board as it is. Press Copy RLE to copy the board's live cells (their bounding box) as RLE, e.g. for Golly; it pauses a running simulation.
- Turn on Wrap edges to join the opposite edges of the board (a torus), so patterns leaving one side come back on the other instead of breaking up at the edge; it can be switched while running. A copied link carries this setting along with the board.
- Change Height and Width to resize the grid (up to 100 × 100); this resets the generation counter and pauses a running simulation.
- Set the generation interval with the slider (0.1s to 1.0s); a change applies to the next generation.
- Press Copy link to copy a link to the current board and the Wrap edges setting (it pauses a running simulation; the link is also put into the address bar, so reloading keeps it until you change the board, which removes it from the address bar again); opening the link brings the board and the setting back.
- Press Start to run the simulation and Stop to pause it.
- Press Step to advance one generation at a time (it pauses a running simulation).
- Press Reset to pause and go back to the board you started from (generation 0, the board before the first Start or Step), so you can tweak a pattern and run it again; it is available once a generation has been advanced.
- The simulation stops by itself once the board stops changing, and a message says so (Start and Step show it too on such a board).

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue - Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, the [Vue - Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar) extension makes the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vitejs.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Run Unit Tests with [Vitest](https://vitest.dev/)

```sh
npm run test:unit

# watch mode
npm run test:unit:watch
```

### Run End-to-End Tests with [Cypress](https://www.cypress.io/)

```sh
npm run test:e2e:dev
```

This runs the end-to-end tests against the Vite development server.
It is much faster than the production build.

But it's still recommended to test the production build with `test:e2e` before deploying (e.g. in CI environments):

```sh
npm run build
npm run test:e2e
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```

## Moving to Cloudflare Workers (#123)

Production is still Cloudflare Pages (the `master` branch). `wrangler.jsonc` serves the same `dist/` from Workers; switch over in this order:

1. In the Cloudflare dashboard, create the Worker `life-game-vue` connected to this repository: production branch `master`, no build command, deploy command `npx wrangler deploy`, and `npx wrangler preview` for the other branches.
2. Check the pages, the 404 page and the response headers on its `*.workers.dev` URL.
3. Remove the custom domain `life-game-vue.nulltemp.com` (and any CNAME left) from Pages, then add it to the Worker's Domains right away; the site may be unreachable in between.
4. Add `routes` (`custom_domain: true`) and `"workers_dev": false` to `wrangler.jsonc`, and update the docs that mention Cloudflare Pages.

To roll back, move the domain back to Pages; keep the Pages project until the switch is verified. Locally, `npx wrangler dev` also applies `_headers` and the 404 page, and `npx wrangler deploy --dry-run` checks the upload without deploying.
