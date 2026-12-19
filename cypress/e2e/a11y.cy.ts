import type { AxeResults, ElementContext, RunOptions } from 'axe-core'

// Automated accessibility checks (#79): axe-core on every page, in both light
// and dark color schemes, at desktop and phone width (#93) (Vuetify's theme and 404.html follow
// prefers-color-scheme). axe-core is injected straight from node_modules rather
// than through cypress-axe, whose peer range doesn't include Cypress 16.
// Only the WCAG 2.0/2.1 A and AA rules run, and any violation fails the test;
// if a rule ever has to be skipped, disable only that rule with a comment why.
// Besides each page as loaded, `/` is checked in states the first paint doesn't
// show (#109): a running simulation (the red Stop button) and the status lines
// (the "no longer changing", RLE and copy messages). axe reports text on a
// v-btn as incomplete rather than checking it, so the Start (#114) and Stop
// buttons' contrast is also computed here.

type AxeApi = {
  run: (context: ElementContext, options: RunOptions) => Promise<AxeResults>
}

const PAGES = ['/', '/privacy/', '/404.html']
const SCHEMES = ['light', 'dark'] as const
// Desktop (Cypress's default) and phone width (a Pixel 7's 412×915, #93)
const VIEWPORTS = [
  { name: 'desktop', width: 1000, height: 660 },
  { name: 'phone', width: 412, height: 915 },
] as const

// The color scheme is emulated through the Chrome DevTools Protocol (as the
// keyboard tests do for key events), so these run in Chromium-family browsers
// (Electron, Chrome) only
function emulateColorScheme(scheme: string) {
  return Cypress.automation('remote:debugger:protocol', {
    command: 'Emulation.setEmulatedMedia',
    params: { features: [{ name: 'prefers-color-scheme', value: scheme }] },
  })
}

// WCAG 2.x contrast ratio of two computed `rgb(...)` colors
function contrastRatio(foreground: string, background: string) {
  const luminance = (color: string) => {
    const [r, g, b] = (color.match(/\d+(\.\d+)?/g) ?? [])
      .slice(0, 3)
      .map((v) => {
        const c = Number(v) / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [high, low] = [luminance(foreground), luminance(background)].sort(
    (x, y) => y - x,
  )
  return (high + 0.05) / (low + 0.05)
}

function visitIn(
  scheme: (typeof SCHEMES)[number],
  viewport: (typeof VIEWPORTS)[number],
  path: string,
  options: Partial<Cypress.VisitOptions> = {},
) {
  cy.viewport(viewport.width, viewport.height)
  cy.wrap(emulateColorScheme(scheme), { log: false })
  // 404.html is served by vite preview with status 200; on Cloudflare it is a 404
  cy.visit(path, options)
  cy.window().then((win) => {
    expect(
      win.matchMedia(`(prefers-color-scheme: ${scheme})`).matches,
    ).to.equal(true)
  })
  if (path === '/') {
    // The board is rendered and Vuetify picked the emulated theme
    cy.get('.box').should('have.length.greaterThan', 0)
    cy.get(`.v-theme--${scheme}`).should('exist')
  }
}

// The pages run under the production CSP (#104), which blocks eval and inline
// scripts, so axe-core is loaded as a same-origin <script src>: the request
// for AXE_PATH is answered with the file from node_modules and never reaches
// the server
const AXE_PATH = '/__e2e__/axe.min.js'

function checkA11y() {
  cy.readFile('node_modules/axe-core/axe.min.js').then((source: string) => {
    cy.intercept(
      { method: 'GET', pathname: AXE_PATH },
      { body: source, headers: { 'content-type': 'text/javascript' } },
    )
    cy.document().then((doc) => {
      const script = doc.createElement('script')
      script.src = AXE_PATH
      doc.head.appendChild(script)
    })
    cy.window().its('axe', { log: false }).should('exist')
    cy.window().then((win) => {
      const axe = (win as unknown as { axe: AxeApi }).axe
      return cy
        .wrap(
          axe.run(win.document, {
            runOnly: {
              type: 'tag',
              values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
            },
          }),
          { log: false },
        )
        .then((results) => {
          const violations = (results as AxeResults).violations
          const summary = violations.map(
            (v) =>
              `${v.id} (${v.impact}): ${v.help}\n` +
              v.nodes.map((n) => `  ${n.target.join(' ')}`).join('\n'),
          )
          expect(violations, summary.join('\n')).to.have.length(0)
        })
    })
  })
}

describe('Accessibility (axe, WCAG 2.x A/AA)', () => {
  afterEach(() => {
    cy.wrap(
      Cypress.automation('remote:debugger:protocol', {
        command: 'Emulation.setEmulatedMedia',
        params: { features: [] },
      }),
      { log: false },
    )
  })

  for (const viewport of VIEWPORTS) {
    for (const scheme of SCHEMES) {
      for (const path of PAGES) {
        it(`${path} has no violations in the ${scheme} color scheme at ${viewport.name} width`, () => {
          visitIn(scheme, viewport, path)
          if (path === '/') {
            // The Start button (#114): text on primary, which in the dark
            // theme was white on #2196F3 (about 3.12:1). axe leaves v-btn
            // text contrast "incomplete" (see the Stop button below)
            cy.contains('button', 'Start').then(($button) => {
              const style = getComputedStyle($button[0])
              expect(
                contrastRatio(style.color, style.backgroundColor),
              ).to.be.at.least(4.5)
            })
          }
          checkA11y()
        })
      }

      // The Stop button (#109): white on red-darken-2, which plain red
      // (#f44336, about 3.68:1) failed
      it(`/ while running has no violations in the ${scheme} color scheme at ${viewport.name} width`, () => {
        visitIn(scheme, viewport, '/')
        cy.contains('button', 'Start').click()
        // Wait for the button's color transition from primary to end
        cy.contains('button', 'Stop')
          .should('be.visible')
          .and('have.css', 'background-color', 'rgb(211, 47, 47)')
          .then(($button) => {
            // axe leaves v-btn text contrast "incomplete" (its absolutely
            // positioned overlay/underlay spans count as overlapping), so it
            // can't catch this; check the ratio here
            const style = getComputedStyle($button[0])
            expect(
              contrastRatio(style.color, style.backgroundColor),
            ).to.be.at.least(4.5)
          })
        checkA11y()
        cy.contains('button', 'Stop').should('be.visible')
      })

      it(`/ with its status messages has no violations in the ${scheme} color scheme at ${viewport.name} width`, () => {
        visitIn(scheme, viewport, '/', {
          // Headless browsers may refuse the real clipboard, so stub it
          onBeforeLoad(win) {
            Object.defineProperty(win.navigator, 'clipboard', {
              value: { writeText: cy.stub().resolves() },
              configurable: true,
            })
          },
        })
        cy.contains('button', 'Clear').click()
        cy.contains('button', 'Step').click()
        cy.get('.unchanging-message').should('be.visible')
        cy.get('.rle-input textarea').type(
          'x = 1, y = 1, rule = B36/S23{enter}o!',
          { delay: 0 },
        )
        cy.contains('button', 'Load RLE').click()
        cy.get('.rle-message').should('contain', 'B36/S23')
        cy.contains('button', 'Copy RLE').click()
        cy.get('.copy-message').should(
          'have.text',
          'RLE copied to the clipboard.',
        )
        cy.get('.unchanging-message').should('be.visible')
        checkA11y()
      })
    }
  }
})
