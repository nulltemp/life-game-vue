import type { AnalyticsEvent } from './analyticsEvents'

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void
  }
}

// Sends a GA4 event. index.html defines window.gtag only on the production
// host, so the dev server, `npm run preview`, Cypress and Cloudflare preview
// URLs send nothing
export const track = (event: AnalyticsEvent) => {
  if (typeof window.gtag !== 'function') {
    return
  }
  try {
    window.gtag('event', event.name, event.params)
  } catch {
    // Analytics failing must never break the game
  }
}
