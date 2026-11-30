<template>
  <v-card class="pa-4">
    <v-card-text class="text-center">
      <!-- Every link opens in a new tab, so each says so: an aria-hidden icon
           for sighted users and hidden text for screen readers (WCAG G201) -->
      <v-btn
        href="https://github.com/nulltemp/life-game-vue"
        target="_blank"
        rel="noopener"
        variant="outlined"
        :append-icon="OPEN_IN_NEW_ICON"
      >
        View on GitHub
        <span class="d-sr-only">{{ NEW_TAB_TEXT }}</span>
      </v-btn>
      <v-btn
        href="https://ko-fi.com/nulltemp"
        target="_blank"
        rel="noopener"
        variant="outlined"
        class="ml-2"
        :append-icon="OPEN_IN_NEW_ICON"
      >
        Support on Ko-fi
        <span class="d-sr-only">{{ NEW_TAB_TEXT }}</span>
      </v-btn>
      <div class="mt-4">
        <a href="https://nulltemp.com/privacy/" target="_blank" rel="noopener">
          Privacy Policy
          <v-icon :icon="OPEN_IN_NEW_ICON" size="x-small" />
          <span class="d-sr-only">{{ NEW_TAB_TEXT }}</span>
        </a>
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
// mdiOpenInNew from Material Design Icons (Apache-2.0), inlined as an SVG path:
// no icon font or @mdi/js is installed, and Vuetify's built-in "svg:" icon set
// draws a path given this way. VIcon is aria-hidden when it isn't clickable.
const OPEN_IN_NEW_ICON =
  'svg:M14,3V5H17.59L7.76,14.83L9.17,16.24L19,6.41V10H21V3M19,19H5V5H12V3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12H19V19Z'
const NEW_TAB_TEXT = '(opens in a new tab)'
</script>
