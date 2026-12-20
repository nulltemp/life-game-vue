// Phone-width checks (#93): the other specs run at Cypress's default 1000×660,
// where the layout's md columns sit side by side. At 412×915 (a Pixel 7's CSS
// viewport, as the sibling sites' Playwright mobile projects use) the columns
// stack and the board is narrower than its 500px maximum.
const PHONE = { width: 412, height: 915 }

// The page never scrolls sideways
function expectNoHorizontalScroll() {
  cy.window().should((win) => {
    expect(win.document.documentElement.scrollWidth).to.be.at.most(
      win.innerWidth,
    )
  })
}

function setSize(label: string, value: string) {
  cy.contains('.v-text-field', label).find('input').as('size')
  cy.get('@size').clear()
  cy.get('@size').type(value)
  cy.get('@size').blur()
}

describe('Phone width', () => {
  beforeEach(() => {
    cy.viewport(PHONE.width, PHONE.height)
  })

  it('should fit the default board without horizontal scroll', () => {
    cy.visit('/')
    cy.get('.box').should('have.length', 100)
    cy.get('.map').should('be.visible')
    cy.get('.map').should(($map) => {
      const rect = $map[0].getBoundingClientRect()
      expect(rect.left).to.be.at.least(0)
      expect(rect.right).to.be.at.most(PHONE.width)
    })
    for (const name of [
      'Start',
      'Step',
      'Reset',
      'Random',
      'Clear',
      'Copy link',
    ]) {
      cy.contains('button', name).should('be.visible')
    }
    expectNoHorizontalScroll()
  })

  it('should fit a 100×100 board without horizontal scroll', () => {
    cy.visit('/')
    setSize('Height', '100')
    setSize('Width', '100')
    cy.get('.box').should('have.length', 10000)
    cy.get('.map').should(($map) => {
      const rect = $map[0].getBoundingClientRect()
      expect(rect.left).to.be.at.least(0)
      expect(rect.right).to.be.at.most(PHONE.width)
    })
    expectNoHorizontalScroll()
  })

  it('should paint the cells a drag passes over', () => {
    const cell = (i: number, j: number) =>
      cy.get(`.box[data-i="${i}"][data-j="${j}"]`)
    const pointer = {
      eventConstructor: 'PointerEvent',
      button: 0,
      pointerId: 1,
      isPrimary: true,
      pointerType: 'touch',
    }
    cy.visit('/')
    cy.contains('button', 'Clear').click()
    cell(2, 0).scrollIntoView()
    cell(2, 0).trigger('pointerdown', pointer)
    cell(2, 4).trigger('pointermove', pointer)
    cell(2, 4).trigger('pointerup', pointer)
    cy.get('.box.live').should('have.length', 5)
    for (let j = 0; j <= 4; j++) cell(2, j).should('have.class', 'live')

    // A touch pointer stays captured by .map, so moving off the board still
    // sends it pointermoves, over the page outside the board: coming back in
    // on (7, 4) paints only that cell, not a line from (4, 0) (#110)
    cell(4, 0).trigger('pointerdown', pointer)
    cy.get('.map').trigger('pointermove', {
      ...pointer,
      clientX: 0,
      clientY: 0,
      force: true,
    })
    cell(7, 4).trigger('pointermove', pointer)
    cell(7, 4).trigger('pointerup', pointer)
    cy.get('.box.live').should('have.length', 7)
    cell(4, 0).should('have.class', 'live')
    cell(7, 4).should('have.class', 'live')
  })

  it('should show the privacy policy without horizontal scroll', () => {
    cy.visit('/privacy/')
    cy.contains('h1', 'プライバシーポリシー').should('be.visible')
    expectNoHorizontalScroll()
  })

  it('should show the not-found page without horizontal scroll', () => {
    cy.visit('/404.html')
    cy.contains('a', "Go to Conway's Game of Life").should('be.visible')
    expectNoHorizontalScroll()
  })
})
