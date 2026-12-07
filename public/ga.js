// Global site tag (gtag.js) - Google Analytics (same GA4 property as nulltemp.com).
// Loaded from index.html as a file, not inline, so the Content-Security-Policy
// in _headers allows it through 'self' instead of a hash that would have to
// follow its text (#98).
// Only on the production host, so the dev server, `npm run preview`,
// Cypress runs and Cloudflare preview URLs aren't tracked
if (location.hostname === 'life-game-vue.nulltemp.com') {
  const gaScript = document.createElement('script')
  gaScript.async = true
  gaScript.src = 'https://www.googletagmanager.com/gtag/js?id=G-Z2N4Q3MS7Y'
  document.head.appendChild(gaScript)

  window.dataLayer = window.dataLayer || []
  window.gtag = function () {
    window.dataLayer.push(arguments)
  }
  window.gtag('js', new Date())
  window.gtag('config', 'G-Z2N4Q3MS7Y')
}
