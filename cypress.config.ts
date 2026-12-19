import { defineConfig } from 'cypress'

export default defineConfig({
  e2e: {
    specPattern: 'cypress/e2e/**/*.{cy,spec}.{js,jsx,ts,tsx}',
    baseUrl: 'http://127.0.0.1:4173',
    // Keep the CSP that cypress/support/hostingHeaders.ts adds from
    // public/_headers (#104). By default Cypress strips the whole header; with
    // these listed it keeps every directive but frame-ancestors (the page runs
    // in Cypress's iframe) and gives its own injected script a nonce
    experimentalCspAllowList: [
      'default-src',
      'child-src',
      'frame-src',
      'script-src',
      'script-src-elem',
      'form-action',
    ],
  },
})
