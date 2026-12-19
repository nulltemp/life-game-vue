// Run every spec under the production response headers, CSP included (#104).
// vite preview ignores public/_headers, so the `/*` block's headers are read
// from that file and added to every HTML page the local server answers, through
// cy.intercept. cypress.config.ts's experimentalCspAllowList keeps Cypress from
// stripping the CSP's script-related directives (it adds a nonce for its own
// injected script instead); only frame-ancestors and X-Frame-Options are still
// removed, since the page runs in Cypress's iframe. Any CSP violation
// (`securitypolicyviolation`) fails the test in afterEach, so a change that
// would break the page only in production (a data: image, an inline script, a
// new host) fails CI. A test that causes one on purpose takes it out with
// cy.cspViolations() and empties it.

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Cypress {
    interface Chainable {
      /**
       * The CSP violations recorded so far in this test: the live list, so an
       * assertion on it waits for a report; empty it (`length = 0`) after
       * causing a violation on purpose
       */
      cspViolations(): Chainable<string[]>
    }
  }
}

// The headers of the `/*` block of public/_headers (name -> value)
export function parseHostingHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {}
  let inBlock = false
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*(#|$)/.test(line)) continue
    if (!/^\s/.test(line)) {
      inBlock = line.trim() === '/*'
      continue
    }
    if (!inBlock) continue
    const colon = line.indexOf(':')
    headers[line.slice(0, colon).trim().toLowerCase()] = line
      .slice(colon + 1)
      .trim()
  }
  if (!headers['content-security-policy']) {
    throw new Error('public/_headers has no Content-Security-Policy on /*')
  }
  return headers
}

let hostingHeaders: Record<string, string> | undefined
const violations: string[] = []

Cypress.Commands.add('cspViolations', () => cy.wrap(violations, { log: false }))

Cypress.on('window:before:load', (win) => {
  win.addEventListener('securitypolicyviolation', (event) => {
    violations.push(
      `${event.violatedDirective} blocked ${event.blockedURI || '(inline)'}` +
        (event.sourceFile
          ? ` at ${event.sourceFile}:${event.lineNumber}`
          : '') +
        (event.sample ? `: ${event.sample}` : ''),
    )
  })
})

beforeEach(() => {
  violations.length = 0
  if (!hostingHeaders) {
    cy.readFile('public/_headers', { log: false }).then((text: string) => {
      hostingHeaders = parseHostingHeaders(text)
    })
  }
  const base = new URL(Cypress.config('baseUrl') as string)
  cy.intercept(
    { method: 'GET', hostname: base.hostname, port: Number(base.port) },
    (req) => {
      if (req.resourceType !== 'document') return
      // Always get a full response (not a 304), so the headers are added to it
      delete req.headers['if-none-match']
      delete req.headers['if-modified-since']
      req.continue((res) => {
        const type = String(res.headers['content-type'] || '')
        if (type.indexOf('text/html') === -1) return
        const headers = hostingHeaders as Record<string, string>
        for (const name in headers) res.headers[name] = headers[name]
      })
    },
  )
})

afterEach(() => {
  cy.wrap(null, { log: false }).then(() => {
    expect(violations.slice(), 'CSP violations').to.deep.equal([])
  })
})
