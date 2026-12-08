<template>
  <v-card class="pa-4 mb-4" tag="section">
    <v-card-title tag="h2">What is Conway's Game of Life?</v-card-title>
    <v-card-text>
      <p class="mb-4">
        Conway's Game of Life is a cellular automaton devised by the
        mathematician John Horton Conway in 1970. It is a zero-player game: you
        set up an initial pattern of live cells, and the board then evolves on
        its own, one generation at a time, following a few simple rules.
      </p>
      <h3 class="text-title-medium font-weight-bold mb-2">Rules</h3>
      <ul class="mb-4 pl-6">
        <li>A live cell with two or three live neighbors survives.</li>
        <li>A dead cell with exactly three live neighbors becomes alive.</li>
        <li>All other live cells die, and all other dead cells stay dead.</li>
      </ul>
      <h3 class="text-title-medium font-weight-bold mb-2">How to play</h3>
      <ul class="pl-6">
        <li>
          Click a cell to toggle it between alive and dead, or drag across the
          board to draw (starting on a live cell erases instead).
        </li>
        <li>
          With the keyboard, Tab to the board, move between cells with the arrow
          keys (Home/End, Ctrl+Home/End for the corners), and press Enter or
          Space to toggle a cell.
        </li>
        <li>Use Random to fill the board, or Clear to start over.</li>
        <li>
          Choose a pattern (such as the glider, pulsar or Gosper glider gun) and
          press Place to clear the board and put it in the middle; a board too
          small for it grows to fit. This resets the generation counter and
          pauses a running simulation.
        </li>
        <li>
          Paste a pattern in RLE format (as LifeWiki and Golly use) into the RLE
          pattern field and press Load RLE to place it in the middle like a
          preset (only Conway's Life, B3/S23, up to 100 × 100). Press Copy RLE
          to copy the board's live cells as RLE for other simulators.
        </li>
        <li>
          Turn on Wrap edges to join the opposite edges of the board, so
          patterns leaving one side come back on the other instead of breaking
          up at the edge (this can be switched while running).
        </li>
        <li>
          Change Height and Width to resize the grid (up to 100 × 100); this
          resets the generation counter and pauses a running simulation.
        </li>
        <li>
          Set the generation interval with the slider (0.1s to 1.0s); a change
          applies to the next generation.
        </li>
        <li>
          Press Copy link to copy a link to the current board and the Wrap edges
          setting (it pauses a running simulation). The link is also put into
          the address bar, so reloading keeps the board until you change it,
          which removes it from the address bar again; opening the link brings
          the board and the setting back, so you can share a pattern or keep it.
        </li>
        <li>Press Start to run the simulation and Stop to pause it.</li>
        <li>
          Press Step to advance one generation at a time (it pauses a running
          simulation).
        </li>
        <li>
          Press Reset to pause and go back to the board you started from
          (generation 0), so you can tweak a pattern and run it again.
        </li>
        <li>
          The simulation stops by itself once the board stops changing, and a
          message says so (Start and Step show it too on such a board).
        </li>
      </ul>
    </v-card-text>
  </v-card>
</template>
