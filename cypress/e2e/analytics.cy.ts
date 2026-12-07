// GA4 events (#94). public/ga.js (loaded by index.html) loads gtag.js and
// defines window.gtag only when location.hostname is the production host. Visiting the production URL
// itself doesn't work: Cypress sends a top-level cy.visit to the real host
// even when an intercept rewrites req.url (CI got the real site's 403). So
// this spec stays on the local preview server and rewrites the host check in
// the served ga.js to the local host instead; gtag.js itself is blocked,
// so nothing reaches Google. The events gtag() pushes stay in
// window.dataLayer, where the test reads them. 'sends nothing on any other
// host' below checks the unmodified page on 127.0.0.1.

const PRODUCTION_HOST_CHECK =
  "location.hostname === 'life-game-vue.nulltemp.com'"

type SentEvent = { name: string; params: Record<string, unknown> }

function openAsProduction(hash = '') {
  // gtag.js (and anything else from Google's hosts) never loads
  cy.intercept({ hostname: 'www.googletagmanager.com' }, { statusCode: 204 })
  cy.intercept({ hostname: 'www.google-analytics.com' }, { statusCode: 204 })
  const localHost = new URL(Cypress.config('baseUrl')!).hostname
  cy.intercept({ method: 'GET', pathname: '/ga.js' }, (req) => {
    // Always get the full body (not a 304), so it can be rewritten
    delete req.headers['if-none-match']
    delete req.headers['if-modified-since']
    req.continue((res) => {
      const script = String(res.body)
      if (script.indexOf(PRODUCTION_HOST_CHECK) === -1) {
        throw new Error(`ga.js no longer contains ${PRODUCTION_HOST_CHECK}`)
      }
      res.body = script.replace(
        PRODUCTION_HOST_CHECK,
        `location.hostname === '${localHost}'`,
      )
      // Keep the rewritten script out of the browser cache: the preview
      // server sends ga.js with an ETag, so a later test would otherwise get
      // a 304 and reuse this rewritten copy (defining gtag on 127.0.0.1)
      delete res.headers['etag']
      delete res.headers['last-modified']
      res.headers['cache-control'] = 'no-store'
    })
  }).as('gaJs')
  cy.visit(`/${hash}`)
  cy.wait('@gaJs')
}

// The gtag('event', name, params) calls in dataLayer (each entry is the
// `arguments` object gtag received)
function sentEvents() {
  return cy.window().then((win) => {
    const dataLayer = (win as unknown as { dataLayer?: ArrayLike<unknown>[] })
      .dataLayer
    const events: SentEvent[] = []
    for (let i = 0; i < (dataLayer ? dataLayer.length : 0); i++) {
      const entry = dataLayer![i]
      if (entry[0] === 'event') {
        events.push({
          name: entry[1] as string,
          params: entry[2] as Record<string, unknown>,
        })
      }
    }
    return events
  })
}

describe('GA4 events', () => {
  it('pushes the lg_ events into dataLayer on the production host', () => {
    // A 4x3 glider (see src/utils/share.ts for the format)
    openAsProduction('#w=4&h=3&c=QuA')
    cy.get('.box').should('have.length', 12)
    cy.window().its('gtag').should('be.a', 'function')

    cy.contains('button', 'Start').click()
    cy.contains('button', 'Stop').click()
    cy.contains('.v-select', 'Pattern').click()
    cy.contains('.v-list-item', 'Pulsar').click()
    cy.contains('button', 'Place').click()
    cy.contains('button', 'Copy link').click()
    // Headless browsers may refuse the clipboard; the event is sent either way
    cy.get('.copy-message').should('be.visible')

    sentEvents().then((events) => {
      expect(events.map((event) => event.name)).to.deep.equal([
        'lg_open_shared',
        'lg_start',
        'lg_place_pattern',
        'lg_copy_link',
      ])
      expect(events[0].params).to.deep.equal({
        width: 4,
        height: 3,
        wrap: false,
      })
      expect(events[1].params).to.deep.equal({
        width: 4,
        height: 3,
        wrap: false,
      })
      expect(events[2].params).to.deep.equal({ pattern: 'pulsar' })
      expect(events[3].params).to.have.property('success').that.is.a('boolean')
    })
  })

  it('sends nothing on any other host', () => {
    // Fetch ga.js afresh (no 304 that could reuse an earlier test's copy) and
    // check the page got the unmodified script
    cy.intercept({ method: 'GET', pathname: '/ga.js' }, (req) => {
      delete req.headers['if-none-match']
      delete req.headers['if-modified-since']
      req.continue((res) => {
        expect(String(res.body)).to.contain(PRODUCTION_HOST_CHECK)
      })
    }).as('gaJs')
    cy.visit('/#w=4&h=3&c=QuA')
    cy.wait('@gaJs')
    cy.get('.box').should('have.length', 12)
    cy.contains('button', 'Start').click()
    cy.contains('button', 'Copy link').click()
    cy.get('.copy-message').should('be.visible')
    cy.window().then((win) => {
      expect((win as unknown as { gtag?: unknown }).gtag).to.equal(undefined)
      expect((win as unknown as { dataLayer?: unknown }).dataLayer).to.equal(
        undefined,
      )
    })
  })
})
