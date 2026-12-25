describe('Life Game E2E Tests', () => {
  beforeEach(() => {
    cy.visit('/')
  })

  it('should load the main page', () => {
    cy.contains("Conway's Game of Life").should('be.visible')
    cy.contains('View on GitHub').should('be.visible')
  })

  it('should display the game grid', () => {
    cy.get('.map').should('be.visible')
    cy.get('.box').should('have.length', 100) // 10x10 grid
  })

  it('should outline the board even when it is empty and dense', () => {
    // Over 40 cells the cells lose their borders, and dead cells are the
    // card's color, so only the board's outline shows where it is (#78)
    cy.contains('.v-text-field', 'Height').find('input').as('height')
    cy.get('@height').clear()
    cy.get('@height').type('50')
    cy.get('@height').blur()
    cy.contains('button', 'Clear').click()
    cy.get('.map').should('have.class', 'no-border')
    cy.get('.live').should('not.exist')
    cy.get('.map')
      .should('have.css', 'outline-style', 'solid')
      .and('have.css', 'outline-width', '1px')
    // The outline doesn't take space: the cells keep their size
    cy.get('.map').then(($map) => {
      const width = $map[0].getBoundingClientRect().width
      cy.get('.box')
        .first()
        .should(($box) => {
          expect($box[0].getBoundingClientRect().width).to.be.closeTo(
            width / 10,
            0.5,
          )
        })
    })
  })

  it('should toggle cell state on click', () => {
    // First box should be dead (white background)
    cy.get('.box').first().should('have.class', 'death')

    // Click to make it alive
    cy.get('.box').first().click()
    cy.get('.box').first().should('have.class', 'live')

    // Click again to make it dead
    cy.get('.box').first().click()
    cy.get('.box').first().should('have.class', 'death')
  })

  it('should change grid size', () => {
    // Vuetify doesn't put the label on the <input>, so find it via its field's label text
    // Change height to 5 (the grid resizes on the input's change event, fired on blur)
    cy.contains('.v-text-field', 'Height').find('input').as('height')
    cy.get('@height').clear()
    cy.get('@height').type('5')
    cy.get('@height').blur()
    cy.get('.box').should('have.length', 50) // 5x10 grid

    // Change width to 5
    cy.contains('.v-text-field', 'Width').find('input').as('width')
    cy.get('@width').clear()
    cy.get('@width').type('5')
    cy.get('@width').blur()
    cy.get('.box').should('have.length', 25) // 5x5 grid
  })

  it('should keep running when a size input is focused and pause on a resize', () => {
    cy.contains('button', 'Start').click()
    cy.contains('.v-text-field', 'Width').find('input').as('width')
    cy.get('@width').focus()
    cy.get('@width').blur()
    cy.contains('button', 'Stop').should('be.visible')
    cy.contains('Generation: 1').should('be.visible')

    cy.get('@width').clear()
    cy.get('@width').type('12')
    cy.get('@width').blur()
    cy.get('.box').should('have.length', 120)
    cy.contains('button', 'Start').should('be.visible')
    cy.contains('Generation: 0').should('be.visible')
  })

  it('should keep the grid when a size input is left blank', () => {
    cy.contains('.v-text-field', 'Width').find('input').as('width')
    cy.get('@width').clear()
    cy.get('@width').blur()
    cy.get('@width').should('have.value', '10')
    cy.get('.box').should('have.length', 100)
    cy.get('.box.live').should('have.length', 5)
  })

  it('should start and stop simulation', () => {
    // Initially button should say "Start"
    cy.contains('button', 'Start').should('be.visible')

    // Click to start
    cy.contains('button', 'Start').click()
    cy.contains('button', 'Stop').should('be.visible')

    // Click to stop
    cy.contains('button', 'Stop').click()
    cy.contains('button', 'Start').should('be.visible')
  })

  it('should increase the generation while running', () => {
    cy.contains('Generation: 0').should('be.visible')
    cy.contains('button', 'Start').click()
    // The first generation, like every later one, comes after one interval
    // (1.0s by default), not at once
    cy.contains('Generation: 0').should('be.visible')
    cy.contains('Generation: 1').should('be.visible')
    cy.contains('Generation: 2').should('be.visible')
    cy.contains('button', 'Stop').click()
  })

  it('should fill the grid randomly with Random', () => {
    // Make Math.random deterministic: < 0.5 means alive, so every cell comes alive
    cy.window().then((win) => {
      cy.stub(win.Math, 'random').returns(0.1)
    })
    cy.contains('button', 'Step').click()
    cy.contains('Generation: 1').should('be.visible')

    cy.contains('button', 'Random').click()
    cy.get('.box.live').should('have.length', 100)
    cy.contains('Generation: 0').should('be.visible')
  })

  it('should clear the grid and reset the generation with Clear', () => {
    cy.contains('button', 'Start').click()
    cy.contains('Generation: 1').should('be.visible')

    cy.contains('button', 'Clear').click()
    cy.get('.box.live').should('have.length', 0)
    cy.get('.box.death').should('have.length', 100)
    cy.contains('Generation: 0').should('be.visible')
    // Clear also stops the simulation
    cy.contains('button', 'Start').should('be.visible')
  })

  it('should change the generation interval with the slider', () => {
    cy.contains('Generation Interval: 1.0s').should('be.visible')
    cy.get('.v-slider-thumb').as('thumb')
    cy.get('@thumb').focus()
    cy.get('@thumb').type('{leftArrow}')
    cy.contains('Generation Interval: 0.9s').should('be.visible')
    cy.get('@thumb').type('{home}')
    cy.contains('Generation Interval: 0.1s').should('be.visible')
    cy.get('@thumb').should('have.attr', 'aria-valuenow', '100')
  })

  // Pointer events are triggered on the cells themselves, so Cypress gives them
  // the clientX/clientY of each cell's center and the app finds the cell with
  // document.elementFromPoint (the events bubble up to .map, and pointerup on to
  // window)
  const cell = (i: number, j: number) =>
    cy.get(`.box[data-i="${i}"][data-j="${j}"]`)
  const pointer = {
    eventConstructor: 'PointerEvent',
    button: 0,
    pointerId: 1,
    isPrimary: true,
  }

  it('should paint the cells a drag passes over', () => {
    cy.contains('button', 'Clear').click()

    // Skip (0, 1) and (0, 2) in pointermove: the cells in between are filled in too
    cell(0, 0).trigger('pointerdown', pointer)
    cell(0, 3).trigger('pointermove', pointer)
    cell(1, 3).trigger('pointermove', pointer)
    cell(1, 3).trigger('pointerup', pointer)
    cy.get('.box.live').should('have.length', 5)
    for (const [i, j] of [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 3],
    ]) {
      cell(i, j).should('have.class', 'live')
    }

    // Moving after pointerup paints nothing
    cell(5, 5).trigger('pointermove', pointer)
    cell(5, 5).should('have.class', 'death')

    // Starting on a live cell erases the cells passed over
    cell(0, 0).trigger('pointerdown', pointer)
    cell(0, 3).trigger('pointermove', pointer)
    cell(0, 3).trigger('pointerup', pointer)
    cy.get('.box.live').should('have.length', 1)
    cell(1, 3).should('have.class', 'live')
  })

  it('should not draw a line to where the pointer comes back onto the board', () => {
    cy.contains('button', 'Clear').click()

    // Leave the board after (0, 2) and come back in on (9, 7): nothing is
    // painted between the two (#110)
    cell(0, 2).trigger('pointerdown', pointer)
    cy.get('.map').trigger('pointerleave', pointer)
    cell(9, 7).trigger('pointermove', pointer)
    cell(9, 5).trigger('pointermove', pointer)
    cell(9, 5).trigger('pointerup', pointer)
    cy.get('.box.live').should('have.length', 4)
    for (const [i, j] of [
      [0, 2],
      [9, 5],
      [9, 6],
      [9, 7],
    ]) {
      cell(i, j).should('have.class', 'live')
    }
  })

  it('should follow only the pointer that started the drag', () => {
    cy.contains('button', 'Clear').click()
    const second = { ...pointer, pointerId: 2, isPrimary: false }

    // A second finger neither paints nor ends the first one's drag (#110)
    cell(0, 0).trigger('pointerdown', pointer)
    cell(5, 5).trigger('pointerdown', second)
    cell(9, 9).trigger('pointermove', second)
    cell(9, 9).trigger('pointerup', second)
    cell(0, 3).trigger('pointermove', pointer)
    cell(0, 3).trigger('pointerup', pointer)
    cy.get('.box.live').should('have.length', 4)
    for (let j = 0; j <= 3; j++) cell(0, j).should('have.class', 'live')
  })

  it('should advance one generation with Step', () => {
    cy.contains('button', 'Step').click()
    cy.contains('Generation: 1').should('be.visible')
    // The initial glider moves: (1, 2) dies and (4, 2) is born
    cy.get('.box.live').should('have.length', 5)
    cell(1, 2).should('have.class', 'death')
    cell(4, 2).should('have.class', 'live')
    cy.contains('button', 'Start').should('be.visible')
  })

  it('should stop the simulation with Step while running', () => {
    cy.contains('button', 'Start').click()
    cy.contains('Generation: 1').should('be.visible')
    cy.contains('button', 'Step').click()
    cy.contains('button', 'Start').should('be.visible')
    cy.contains('Generation: 2').should('be.visible')
    // No more generations once stopped (the default interval is 1.0s)
    // eslint-disable-next-line cypress/no-unnecessary-waiting
    cy.wait(1500)
    cy.contains('Generation: 2').should('be.visible')
  })

  it('should go back to the starting board with Reset', () => {
    cy.contains('button', 'Reset').should('be.disabled')
    // Draw a cell of our own, so the board isn't just the initial glider
    cell(9, 9).click()
    cy.get('.box.live').should('have.length', 6)
    cy.contains('button', 'Start').click()
    cy.contains('Generation: 2').should('be.visible')
    cy.contains('button', 'Reset').should('not.be.disabled').click()
    cy.contains('Generation: 0').should('be.visible')
    cy.contains('button', 'Start').should('be.visible').and('have.focus')
    cy.contains('button', 'Reset').should('be.disabled')
    cy.get('.box.live').should('have.length', 6)
    for (const [i, j] of [
      [1, 2],
      [2, 3],
      [3, 1],
      [3, 2],
      [3, 3],
      [9, 9],
    ]) {
      cell(i, j).should('have.class', 'live')
    }
    // An edit at generation 0 becomes the board Reset goes back to
    cell(9, 9).click()
    cy.contains('button', 'Step').click()
    cy.contains('button', 'Reset').click()
    cy.get('.box.live').should('have.length', 5)
    cell(9, 9).should('have.class', 'death')
  })

  it('should say when the board is no longer changing', () => {
    cy.contains('button', 'Clear').click()
    cy.get('[role="status"]').should(
      'not.contain',
      'The board is no longer changing.',
    )

    // Start on a board that wouldn't change stops at once
    cy.contains('button', 'Start').click()
    cy.get('[role="status"]').should(
      'contain',
      'The board is no longer changing.',
    )
    cy.contains('button', 'Start').should('be.visible')
    cy.contains('Generation: 0').should('be.visible')

    // Editing the board hides the message
    cell(0, 0).trigger('pointerdown', pointer)
    cell(0, 0).trigger('pointerup', pointer)
    cy.get('[role="status"]').should(
      'not.contain',
      'The board is no longer changing.',
    )

    // Step on a single cell: it dies (the board changes), then nothing changes
    cy.contains('button', 'Step').click()
    cy.contains('Generation: 1').should('be.visible')
    cy.get('[role="status"]').should(
      'not.contain',
      'The board is no longer changing.',
    )
    cy.contains('button', 'Step').click()
    cy.get('[role="status"]').should(
      'contain',
      'The board is no longer changing.',
    )
    cy.contains('Generation: 1').should('be.visible')
  })

  // The board is one tab stop (roving tabindex): exactly one cell is tabbable
  const onlyTabbable = (label: string) => {
    cy.get('.box[tabindex="0"]')
      .should('have.length', 1)
      .and('have.attr', 'aria-label', label)
    cy.get('.box[tabindex="-1"]').should('have.length', 99)
  }

  it('should move focus over the board with the arrow keys', () => {
    onlyTabbable('Row 1, column 1')
    cell(0, 0).focus()
    cy.focused().should('have.attr', 'aria-label', 'Row 1, column 1')

    cy.focused().type('{rightArrow}')
    cy.focused().should('have.attr', 'aria-label', 'Row 1, column 2')
    onlyTabbable('Row 1, column 2')

    cy.focused().type('{downArrow}')
    cy.focused().should('have.attr', 'aria-label', 'Row 2, column 2')
    onlyTabbable('Row 2, column 2')

    // Moving doesn't change any cell
    cy.get('.box.live').should('have.length', 5)

    cy.focused().type('{ctrl}{end}')
    cy.focused().should('have.attr', 'aria-label', 'Row 10, column 10')
    onlyTabbable('Row 10, column 10')
  })

  // cy.type() only dispatches synthetic key events, which (unlike a real key
  // press) don't run the button's default action, the click (detail 0) that
  // toggles the cell. So press the keys through the Chrome DevTools Protocol,
  // which the browser treats as real input (Chromium-family browsers only,
  // like Cypress's default Electron). Cypress.automation() sends the command
  // as soon as it's called, so call it inside cy.then() to run it in queue
  // order (after the focus() before it), not while the test body is queueing
  // the commands. repeats adds that many auto-repeated keyDowns (autoRepeat,
  // i.e. event.repeat) before the keyUp, as holding the key down does
  const pressKey = (key: 'Enter' | ' ', repeats = 0) => {
    const keyEvent = {
      key,
      code: key === ' ' ? 'Space' : 'Enter',
      windowsVirtualKeyCode: key === ' ' ? 32 : 13,
    }
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Input.dispatchKeyEvent',
        params: {
          type: 'keyDown',
          text: key === ' ' ? ' ' : '\r',
          ...keyEvent,
        },
      }),
    )
    for (let n = 0; n < repeats; n++) {
      cy.then(() =>
        Cypress.automation('remote:debugger:protocol', {
          command: 'Input.dispatchKeyEvent',
          params: {
            type: 'keyDown',
            text: key === ' ' ? ' ' : '\r',
            autoRepeat: true,
            ...keyEvent,
          },
        }),
      )
    }
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Input.dispatchKeyEvent',
        params: { type: 'keyUp', ...keyEvent },
      }),
    )
  }

  for (const [name, key] of [
    ['Enter', 'Enter'],
    ['Space', ' '],
  ] as const) {
    it(`should toggle the focused cell once with ${name}`, () => {
      cell(0, 0).focus()
      cell(0, 0).should('have.class', 'death')
      cell(0, 0).should('have.attr', 'aria-pressed', 'false')

      pressKey(key)
      cell(0, 0).should('have.class', 'live')
      cell(0, 0).should('have.attr', 'aria-pressed', 'true')
      // Only that cell changed (the glider's 5 cells plus this one)
      cy.get('.box.live').should('have.length', 6)

      pressKey(key)
      cell(0, 0).should('have.class', 'death')
      cell(0, 0).should('have.attr', 'aria-pressed', 'false')
      cy.get('.box.live').should('have.length', 5)
      cy.focused().should('have.attr', 'aria-label', 'Row 1, column 1')
    })
  }

  // Holding Enter makes the browser click the button again on every
  // auto-repeated keyDown; the board cancels those, so one press is one
  // toggle (#97). With 3 repeats a toggle per keyDown would end on dead
  it('should toggle the focused cell once while Enter is held down', () => {
    cell(0, 0).focus()
    cell(0, 0).should('have.class', 'death')

    pressKey('Enter', 3)
    cell(0, 0).should('have.class', 'live')
    cell(0, 0).should('have.attr', 'aria-pressed', 'true')
    cy.get('.box.live').should('have.length', 6)
    cy.focused().should('have.attr', 'aria-label', 'Row 1, column 1')
  })

  it('should restore a shared board from the link', () => {
    // A 4x3 glider (see src/utils/share.ts for the format)
    cy.visit('/#w=4&h=3&c=QuA')
    cy.get('.box').should('have.length', 12)
    cy.get('.box.live').should('have.length', 5)
    cy.get('.box').eq(1).should('have.class', 'live')
    cy.get('.box').eq(0).should('have.class', 'death')
  })

  it('should say so when a shared link is cut off', () => {
    // A 4x3 glider's link with the end of its cells cut off
    cy.visit('/#w=4&h=3&c=Q')
    cy.get('.copy-message')
      .should('be.visible')
      .and('contain.text', "This link's board couldn't be read")
      .parent()
      .should('have.attr', 'role', 'status')
    // The glider stays, and the broken link is dropped from the address bar
    cy.get('.box').should('have.length', 100)
    cy.get('.box.live').should('have.length', 5)
    cy.location('hash').should('equal', '')
  })

  it('should not mention a link for an unrelated hash', () => {
    cy.visit('/#about')
    cy.get('.box').should('have.length', 100)
    cy.get('.copy-message').should('not.exist')
    cy.location('hash').should('equal', '#about')
  })

  it('should put the board into the URL with Copy link', () => {
    cy.get('.box').first().click()
    cy.contains('button', 'Copy link').click()
    // Headless browsers may refuse the clipboard, but the address bar is updated either way
    cy.get('.copy-message').should('be.visible')
    cy.location('hash').should('match', /^#w=10&h=10&c=/)
    cy.reload()
    cy.get('.box').first().should('have.class', 'live')
    cy.get('.box.live').should('have.length', 6)
  })

  it('should carry Wrap edges in the link', () => {
    cy.contains('.v-switch', 'Wrap edges').find('input').check()
    cy.contains('button', 'Copy link').click()
    cy.get('.copy-message').should('be.visible')
    cy.location('hash').should('match', /^#w=10&h=10&c=[A-Za-z0-9_-]+&wrap=1$/)
    cy.reload()
    cy.contains('.v-switch', 'Wrap edges').find('input').should('be.checked')
    cy.get('.box.live').should('have.length', 5)
    // Switching it off rewrites the hash, so a reload keeps it off
    cy.contains('.v-switch', 'Wrap edges').find('input').uncheck()
    cy.location('hash').should('match', /^#w=10&h=10&c=[A-Za-z0-9_-]+$/)
    cy.reload()
    cy.contains('.v-switch', 'Wrap edges')
      .find('input')
      .should('not.be.checked')
    cy.get('.box.live').should('have.length', 5)
  })

  it('should drop the shared board from the URL once it is edited', () => {
    cy.visit('/#w=4&h=3&c=QuA')
    cy.get('.box').should('have.length', 12)
    cy.get('.box').first().click()
    cy.location('hash').should('equal', '')
    // A reload no longer brings back the pre-edit board, but the glider
    cy.reload()
    cy.get('.box').should('have.length', 100)
  })

  it("should link to this site's own privacy policy", () => {
    // have.attr / not.have.attr change the subject to the attribute's value
    // (undefined for a missing one), so query the link again before clicking
    cy.contains('a', 'Privacy Policy').should('have.attr', 'href', '/privacy/')
    cy.contains('a', 'Privacy Policy').should('not.have.attr', 'target')
    cy.contains('a', 'Privacy Policy').click()
    cy.location('pathname').should('equal', '/privacy/')
    cy.get('link[rel="canonical"]').should(
      'have.attr',
      'href',
      'https://life-game-vue.nulltemp.com/privacy/',
    )
    cy.contains('h1', 'プライバシーポリシー')
    cy.get('#en').should('have.attr', 'lang', 'en')
    cy.contains('a', "Go to Conway's Game of Life").should(
      'have.attr',
      'href',
      '/',
    )
  })

  it('should have a noindex not-found page', () => {
    cy.visit('/404.html')
    cy.get('meta[name="robots"]').should('have.attr', 'content', 'noindex')
    cy.contains('a', "Go to Conway's Game of Life").should(
      'have.attr',
      'href',
      '/',
    )
  })

  // vite preview ignores _headers, so check the served file's rules instead
  // of the response headers (#87)
  it('should set the Cloudflare response header rules in _headers', () => {
    cy.request('/_headers').then((response) => {
      // Path line (unindented) -> its indented header lines
      const rules: Record<string, string[]> = {}
      let path: string | null = null
      for (const line of String(response.body).split('\n')) {
        if (/^\s*(#|$)/.test(line)) continue
        if (/^\s/.test(line)) {
          expect(path, `header outside a path block: ${line}`).not.to.equal(
            null,
          )
          rules[path as string].push(line.trim())
        } else {
          path = line.trim()
          rules[path] = rules[path] ?? []
        }
      }
      expect(rules['/*']).to.include.members([
        'X-Content-Type-Options: nosniff',
        'Referrer-Policy: strict-origin-when-cross-origin',
        'X-Frame-Options: DENY',
      ])
      // The CSP (#98): scripts only from this site (ga.js, not inline) and
      // gtag.js's host, data sent only here and to GA4's hosts
      const csp = rules['/*'].filter(
        (line) => line.indexOf('Content-Security-Policy: ') === 0,
      )
      expect(csp, 'Content-Security-Policy on /*').to.have.length(1)
      const directives = csp[0]
        .replace('Content-Security-Policy: ', '')
        .split(';')
        .map((directive) => directive.trim())
      // *.analytics.google.com doesn't match analytics.google.com itself, so
      // Google's CSP guide asks for *.google.com
      const ga =
        'https://*.google-analytics.com https://*.analytics.google.com https://*.google.com https://*.googletagmanager.com'
      expect(directives).to.have.members([
        "default-src 'self'",
        "script-src 'self' https://*.googletagmanager.com",
        `connect-src 'self' ${ga}`,
        "img-src 'self' https://*.google-analytics.com https://*.googletagmanager.com",
        // Vuetify inserts its theme as a <style> element at run time
        "style-src 'self' 'unsafe-inline'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
        "frame-ancestors 'none'",
      ])
      // Only the hashed files may be cached for good, not the HTML
      expect(rules['/*'].join('\n')).not.to.contain('immutable')
      expect(rules['/assets/*']).to.include(
        'Cache-Control: public, max-age=31536000, immutable',
      )
    })
  })

  // cypress/support/hostingHeaders.ts adds _headers' CSP to every page and
  // fails a test on any violation (#104); check that it is really enforced and
  // that violations are caught, on both pages
  for (const path of ['/', '/404.html']) {
    it(`should run ${path} under the CSP from _headers`, () => {
      cy.visit(path)
      cy.document().then((doc) => {
        // img-src has no data:, and script-src allows no inline scripts
        const image = doc.createElement('img')
        image.src =
          'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
        doc.body.appendChild(image)
        const script = doc.createElement('script')
        script.textContent = 'window.__inlineScriptRan = true'
        doc.body.appendChild(script)
      })
      cy.window().its('__inlineScriptRan', { log: false }).should('not.exist')
      // Wait for both reports, then forget them so afterEach doesn't fail
      cy.cspViolations()
        .should((violations) => {
          expect(violations.join('\n')).to.contain('img-src blocked data')
          expect(violations.join('\n')).to.contain('script-src')
        })
        .then((violations) => {
          violations.length = 0
        })
    })
  }

  it('should build a sitemap that robots.txt points at', () => {
    cy.request('/sitemap.xml').then((response) => {
      expect(response.status).to.equal(200)
      const body = String(response.body)
      expect(body).to.contain('<loc>https://life-game-vue.nulltemp.com/</loc>')
      expect(body).to.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/)
    })
    cy.request('/robots.txt')
      .its('body')
      .should(
        'match',
        /^Sitemap: https:\/\/life-game-vue\.nulltemp\.com\/sitemap\.xml$/m,
      )
  })

  it('should have working GitHub link', () => {
    cy.get('a[href*="github.com"]').should('have.attr', 'target', '_blank')
  })

  it('should say that the external links open in a new tab', () => {
    for (const href of [
      'https://github.com/nulltemp/life-game-vue',
      'https://ko-fi.com/nulltemp',
    ]) {
      cy.get(`a[href="${href}"]`).within(() => {
        // Visually hidden text for screen readers, plus a visible icon
        cy.get('.d-sr-only')
          .should('have.text', '(opens in a new tab)')
          .and('have.css', 'position', 'absolute')
          .and('have.css', 'width', '1px')
        cy.get('.v-icon svg')
          .should('be.visible')
          .closest('.v-icon')
          .should('have.attr', 'aria-hidden', 'true')
      })
    }
  })

  it('should have working Ko-fi link', () => {
    cy.get('a[href="https://ko-fi.com/nulltemp"]')
      .should('be.visible')
      .and('have.attr', 'target', '_blank')
  })

  it('should place a preset pattern, growing the board if needed', () => {
    cy.contains('button', 'Start').click()
    cy.contains('.v-select', 'Pattern').click()
    cy.contains('.v-list-item', 'Gosper glider gun').click()
    cy.contains('button', 'Place').click()
    // 36x9 gun plus a 2-cell margin on each side of the too-small width
    cy.get('.box').should('have.length', 10 * 40)
    cy.get('.box.live').should('have.length', 36)
    cy.contains('button', 'Start').should('be.visible')
    cy.contains('Generation: 0').should('be.visible')
    cy.contains('.v-text-field', 'Width')
      .find('input')
      .should('have.value', '40')

    cy.contains('.v-select', 'Pattern').click()
    cy.contains('.v-list-item', 'Pulsar').click()
    cy.contains('button', 'Place').click()
    // The board already fits the 13x13 pulsar on its width, so only the height grows
    cy.get('.box').should('have.length', 17 * 40)
    cy.get('.box.live').should('have.length', 48)
  })

  it('should wrap a glider around the edges when Wrap edges is on', () => {
    cy.contains('.v-switch', 'Wrap edges').find('input').check()
    cy.contains('.v-switch', 'Wrap edges').find('input').should('be.checked')
    // On the 10x10 board the glider moves one cell diagonally every 4
    // generations, so it is back where it started after 40
    for (let n = 0; n < 40; n++) {
      cy.contains('button', 'Step').click()
    }
    cy.contains('Generation: 40').should('be.visible')
    cy.get('.box.live').should('have.length', 5)
    cy.get('.box').eq(12).should('have.class', 'live')
    cy.get('.box').eq(23).should('have.class', 'live')
    cy.get('.box').eq(31).should('have.class', 'live')
    cy.get('.box').eq(32).should('have.class', 'live')
    cy.get('.box').eq(33).should('have.class', 'live')
  })

  // RLE import and export (#101)
  it('should load a pasted RLE pattern and report invalid ones', () => {
    cy.contains('button', 'Start').click()
    cy.get('.rle-input textarea').as('rle')
    cy.get('@rle').should('have.attr', 'aria-label', 'RLE pattern')
    // Gosper glider gun as LifeWiki hands it out, comment line included
    cy.get('@rle').type(
      '#N Gosper glider gun{enter}x = 36, y = 9, rule = B3/S23{enter}' +
        '24bo$22bobo$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o$' +
        '2o8bo3bob2o4bobo$10bo5bo7bo$11bo3bo$12b2o!',
      { delay: 0 },
    )
    cy.contains('button', 'Load RLE').click()
    cy.get('.box').should('have.length', 10 * 40)
    cy.get('.box.live').should('have.length', 36)
    cy.contains('button', 'Start').should('be.visible')
    cy.contains('Generation: 0').should('be.visible')
    cy.get('.rle-message')
      .should('have.text', 'Loaded a 36×9 pattern.')
      .parent()
      .should('have.attr', 'role', 'status')

    // Another rule is refused and the board stays as it is
    cy.get('@rle').clear()
    cy.get('@rle').type('x = 3, y = 3, rule = B36/S23{enter}bo$2bo$3o!', {
      delay: 0,
    })
    cy.get('.rle-message').should('not.exist')
    cy.contains('button', 'Load RLE').click()
    cy.get('.rle-message').should('contain', 'B36/S23')
    cy.get('.box.live').should('have.length', 36)
  })

  it('should copy the board as RLE with Copy RLE', () => {
    // Headless browsers may refuse the real clipboard, so stub it
    cy.visit('/', {
      onBeforeLoad(win) {
        Object.defineProperty(win.navigator, 'clipboard', {
          value: { writeText: cy.stub().as('writeText').resolves() },
          configurable: true,
        })
      },
    })
    cy.contains('button', 'Copy RLE').click()
    cy.get('@writeText').should(
      'have.been.calledOnceWith',
      'x = 3, y = 3, rule = B3/S23\nbo$2bo$3o!\n',
    )
    cy.contains('RLE copied to the clipboard.').should('be.visible')
  })
})
