// Vuetify: components and directives are imported on demand by
// vite-plugin-vuetify (autoImport in vite.config.ts), so only the ones used are bundled.
// Import the base styles before App, so the components' own CSS comes after them.
// Only the core styles: the utility and color classes in use are in ./styles/utilities.css
import 'vuetify/styles/core'
import './styles/utilities.css'
import { createVuetify } from 'vuetify'

import { createApp } from 'vue'
import App from './App.vue'

const vuetify = createVuetify({
  theme: {
    themes: {
      // Vuetify's light default (0.6) makes the floating labels of the
      // Height/Width/Pattern fields #7a7a7a on white, 4.29:1, below WCAG AA's
      // 4.5:1 (#79); 0.7 (the dark theme's default) gives #646464, about 5.9:1.
      // Merged onto the defaults, so the other variables are unchanged
      light: { variables: { 'medium-emphasis-opacity': 0.7 } },
    },
  },
})

const app = createApp(App)

app.use(vuetify)

app.mount('#app')
