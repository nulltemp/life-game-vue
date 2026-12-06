// GA4 events (#94). index.html loads gtag.js and defines window.gtag only on
// the production host, so this spec opens the page under that host: every
// request to it is answered by the local preview server (cy.intercept rewrites
// the URL), and gtag.js itself is blocked, so nothing reaches Google. The
// events gtag() pushes stay in window.dataLayer, where the test reads them.

const PRODUCTION_ORIGIN = 'https://life-game-vue.nulltemp.com'

type SentEvent = { name: string; params: Record<string, unknown> }

function openAsProduction(hash = '') {
  // gtag.js (and anything else from Google's hosts) never loads
  cy.intercept({ hostname: 'www.googletagmanager.com' }, { statusCode: 204 })
  cy.intercept({ hostname: 'www.google-analytics.com' }, { statusCode: 204 })
  cy.intercept({ hostname: 'life-game-vue.nulltemp.com' }, (req) => {
    req.url =
      Cypress.config('baseUrl') + req.url.slice(PRODUCTION_ORIGIN.length)
  })
  cy.visit(`${PRODUCTION_ORIGIN}/${hash}`)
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
    cy.visit('/#w=4&h=3&c=QuA')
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
