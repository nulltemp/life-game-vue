import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import LifeGame from '@/components/LifeGame.vue'
import { decodeBoard, encodeBoard } from '@/utils/share'

// Mock CSS
vi.mock('*.css', () => ({}))
vi.mock('vuetify/styles', () => ({}))

// Vuetify relies on ResizeObserver, which jsdom does not provide
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// Unmount every wrapper after its test, so a component left mounted doesn't
// keep its window listeners (e.g. hashchange, which drops a broken share
// link's hash) and react to later tests
enableAutoUnmount(afterEach)

const UNCHANGING = 'The board is no longer changing.'

const mountLifeGame = (options: { attachTo?: HTMLElement } = {}) => {
  const wrapper = mount(LifeGame, {
    global: { plugins: [createVuetify()] },
    ...options,
  })
  // The Pattern select's (closed) menu registers with Vuetify's overlay stack
  // through a 0ms setTimeout on mount; run it now, so getTimerCount() only
  // counts the simulation loop's timer
  vi.runOnlyPendingTimers()
  return wrapper
}

const liveIndexes = (wrapper: ReturnType<typeof mountLifeGame>) =>
  wrapper
    .findAll('.box')
    .map((box, index) => (box.classes('live') ? index : -1))
    .filter((index) => index >= 0)

const wrapSwitchOf = (wrapper: ReturnType<typeof mountLifeGame>) =>
  wrapper.find<HTMLInputElement>('.v-switch input[type="checkbox"]')

describe('LifeGame.vue', () => {
  beforeEach(() => {
    // Fake only the APIs the simulation loop uses, so getTimerCount() isn't
    // inflated by setImmediate calls made internally by Vuetify/jsdom on mount
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders a 10x10 grid with the initial glider', () => {
    const wrapper = mountLifeGame()
    expect(wrapper.findAll('.box')).toHaveLength(100)
    expect(liveIndexes(wrapper)).toEqual([12, 23, 31, 32, 33])
  })

  it('toggles a cell on press', async () => {
    const wrapper = mountLifeGame()
    const press = async (index: number) => {
      await wrapper.findAll('.box')[index].trigger('pointerdown')
      window.dispatchEvent(new PointerEvent('pointerup'))
    }
    expect(wrapper.findAll('.box')[0].classes()).toContain('death')

    await press(0)
    expect(wrapper.findAll('.box')[0].classes()).toContain('live')

    await press(0)
    expect(wrapper.findAll('.box')[0].classes()).toContain('death')
  })

  it("paints every cell dragged over with the pressed cell's new value", async () => {
    const wrapper = mountLifeGame()
    const box = (index: number) => wrapper.findAll('.box')[index]

    // Drawing: start on a dead cell, so the whole drag makes cells alive,
    // including one that was already alive (12) which must stay alive
    await box(10).trigger('pointerdown')
    for (const index of [11, 12, 13]) {
      await box(index).trigger('pointermove')
    }
    window.dispatchEvent(new PointerEvent('pointerup'))
    // Moving after release paints nothing
    await box(14).trigger('pointermove')
    expect(liveIndexes(wrapper)).toEqual([10, 11, 12, 13, 23, 31, 32, 33])

    // Erasing: start on a live cell, so the drag kills cells
    await box(31).trigger('pointerdown')
    await box(32).trigger('pointermove')
    await box(33).trigger('pointermove')
    window.dispatchEvent(new PointerEvent('pointercancel'))
    expect(liveIndexes(wrapper)).toEqual([10, 11, 12, 13, 23])
  })

  it('fills the cells skipped between two pointer positions', async () => {
    const wrapper = mountLifeGame()
    const box = (index: number) => wrapper.findAll('.box')[index]

    // One pointermove from row 5, column 0 straight to row 5, column 4,
    // then diagonally to row 8, column 7
    await box(50).trigger('pointerdown')
    await box(54).trigger('pointermove')
    await box(87).trigger('pointermove')
    window.dispatchEvent(new PointerEvent('pointerup'))
    expect(liveIndexes(wrapper)).toEqual([
      12, 23, 31, 32, 33, 50, 51, 52, 53, 54, 65, 76, 87,
    ])

    // A new drag doesn't connect to where the last one ended
    await box(0).trigger('pointerdown')
    await box(2).trigger('pointermove')
    window.dispatchEvent(new PointerEvent('pointerup'))
    expect(liveIndexes(wrapper)).toEqual([
      0, 1, 2, 12, 23, 31, 32, 33, 50, 51, 52, 53, 54, 65, 76, 87,
    ])
  })

  it("doesn't draw a line to where the pointer comes back onto the board (#110)", async () => {
    const wrapper = mountLifeGame()
    const box = (index: number) => wrapper.findAll('.box')[index]
    const map = wrapper.find('.map')

    // A mouse: press on row 1, column 3, leave the board and come back in on
    // row 9, column 8, then move on to row 9, column 6
    await box(3).trigger('pointerdown')
    await map.trigger('pointerleave')
    await box(98).trigger('pointermove')
    await box(96).trigger('pointermove')
    window.dispatchEvent(new PointerEvent('pointerup'))
    expect(liveIndexes(wrapper)).toEqual([3, 12, 23, 31, 32, 33, 96, 97, 98])

    // A touch pointer stays captured, so its moves off the board still reach
    // .map, but over something that isn't a cell
    await box(70).trigger('pointerdown')
    await map.trigger('pointermove')
    await box(75).trigger('pointermove')
    window.dispatchEvent(new PointerEvent('pointerup'))
    expect(liveIndexes(wrapper)).toEqual([
      3, 12, 23, 31, 32, 33, 70, 75, 96, 97, 98,
    ])
  })

  it('follows only the pointer that started the drag (#110)', async () => {
    const wrapper = mountLifeGame()
    const box = (index: number) => wrapper.findAll('.box')[index]
    const first = { pointerId: 1, isPrimary: true }
    const second = { pointerId: 2, isPrimary: false }

    await box(0).trigger('pointerdown', first)
    // A second finger neither paints nor moves the line's start
    await box(9).trigger('pointerdown', second)
    await box(90).trigger('pointermove', second)
    await box(2).trigger('pointermove', first)
    // Lifting the second finger doesn't end the drag
    window.dispatchEvent(new PointerEvent('pointerup', second))
    await box(4).trigger('pointermove', first)
    expect(liveIndexes(wrapper)).toEqual([0, 1, 2, 3, 4, 12, 23, 31, 32, 33])

    window.dispatchEvent(new PointerEvent('pointerup', first))
    await box(6).trigger('pointermove', first)
    expect(liveIndexes(wrapper)).toEqual([0, 1, 2, 3, 4, 12, 23, 31, 32, 33])
  })

  it('starts over on a new primary press even if a release was missed', async () => {
    const wrapper = mountLifeGame()
    const box = (index: number) => wrapper.findAll('.box')[index]

    await box(0).trigger('pointerdown', { pointerId: 1, isPrimary: true })
    // No pointerup for pointer 1: the next press starts a new drag
    await box(50).trigger('pointerdown', { pointerId: 3, isPrimary: true })
    await box(52).trigger('pointermove', { pointerId: 3, isPrimary: true })
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 3 }))
    expect(liveIndexes(wrapper)).toEqual([0, 12, 23, 31, 32, 33, 50, 51, 52])
  })

  it('ignores presses with a non-primary button', async () => {
    const wrapper = mountLifeGame()
    await wrapper.findAll('.box')[0].trigger('pointerdown', { button: 2 })
    expect(wrapper.findAll('.box')[0].classes()).toContain('death')
  })

  it('advances generations while started and stops on stop', async () => {
    const wrapper = mountLifeGame()
    const startButton = () =>
      wrapper.findAll('button').find((b) => /^(Start|Stop)$/.test(b.text()))!

    await startButton().trigger('click')
    expect(startButton().text()).toBe('Stop')
    // The first generation waits one interval, like the later ones
    expect(wrapper.text()).toContain('Generation: 0')
    await vi.advanceTimersByTimeAsync(999)
    expect(wrapper.text()).toContain('Generation: 0')
    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.text()).toContain('Generation: 1')
    // Glider after 1 generation
    expect(liveIndexes(wrapper)).toEqual([21, 23, 32, 33, 42])

    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toContain('Generation: 2')

    await startButton().trigger('click')
    expect(startButton().text()).toBe('Start')
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.text()).toContain('Generation: 2')
  })

  it('applies a new interval to the pending generation while running', async () => {
    const wrapper = mountLifeGame()
    const startButton = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Start')!
    await startButton.trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toContain('Generation: 1')

    // Shorten the interval from 1.0s to 0.1s right after a generation
    wrapper
      .findComponent({ name: 'VSlider' })
      .vm.$emit('update:modelValue', 100)
    await wrapper.vm.$nextTick()
    // Still a single loop, not a second one next to the old timer
    expect(vi.getTimerCount()).toBe(1)

    await vi.advanceTimersByTimeAsync(100)
    expect(wrapper.text()).toContain('Generation: 2')
    await vi.advanceTimersByTimeAsync(100)
    expect(wrapper.text()).toContain('Generation: 3')
    expect(vi.getTimerCount()).toBe(1)
  })

  it('does not start the simulation when the interval changes while stopped', async () => {
    const wrapper = mountLifeGame()
    wrapper
      .findComponent({ name: 'VSlider' })
      .vm.$emit('update:modelValue', 100)
    await wrapper.vm.$nextTick()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toContain('Generation: 0')
  })

  it('stops the simulation timer on unmount', async () => {
    const wrapper = mountLifeGame()
    const startButton = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Start')!
    await startButton.trigger('click')
    expect(vi.getTimerCount()).toBe(1)

    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('clears the grid and resets the generation counter', async () => {
    const wrapper = mountLifeGame()
    const startButton = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Start')!
    await startButton.trigger('click')

    const clearButton = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Clear')!
    await clearButton.trigger('click')

    expect(liveIndexes(wrapper)).toEqual([])
    expect(wrapper.text()).toContain('Generation: 0')
  })

  it('keeps the grid columns until the Width input is committed', async () => {
    const wrapper = mountLifeGame()
    const columns = () =>
      wrapper.find<HTMLElement>('.map').element.style.gridTemplateColumns
    const widthInput = wrapper
      .findAll('.v-text-field')
      .find((field) => field.text().includes('Width'))!
      .find('input')
    expect(columns()).toBe('repeat(10, 1fr)')

    // Typing alone must not reflow the existing cells
    // (set the value by hand: setValue() also fires change, which commits it)
    ;(widthInput.element as HTMLInputElement).value = '5'
    await widthInput.trigger('input')
    expect(columns()).toBe('repeat(10, 1fr)')
    expect(wrapper.findAll('.box')).toHaveLength(100)

    await widthInput.trigger('change')
    expect(columns()).toBe('repeat(5, 1fr)')
    expect(wrapper.findAll('.box')).toHaveLength(50)
  })

  it('resets the generation counter when the grid is resized', async () => {
    const wrapper = mountLifeGame()
    const button = (text: string) =>
      wrapper.findAll('button').find((b) => b.text() === text)!
    const widthInput = wrapper
      .findAll('.v-text-field')
      .find((field) => field.text().includes('Width'))!
      .find('input')

    await button('Step').trigger('click')
    await button('Step').trigger('click')
    expect(wrapper.text()).toContain('Generation: 2')

    // Committing the current size again changes nothing
    await widthInput.setValue('10')
    expect(wrapper.text()).toContain('Generation: 2')

    await widthInput.setValue('12')
    expect(wrapper.findAll('.box')).toHaveLength(120)
    expect(wrapper.text()).toContain('Generation: 0')
  })

  it.each(['Height', 'Width'])(
    'keeps running when %s is focused, and pauses once it resizes the grid',
    async (label) => {
      const wrapper = mountLifeGame()
      const startButton = () =>
        wrapper.findAll('button').find((b) => /^(Start|Stop)$/.test(b.text()))!
      const input = wrapper
        .findAll('.v-text-field')
        .find((field) => field.text().includes(label))!
        .find('input')

      await startButton().trigger('click')
      await vi.advanceTimersByTimeAsync(1000)
      expect(wrapper.text()).toContain('Generation: 1')

      // Tabbing through or clicking into the field doesn't stop it
      await input.trigger('focus')
      await input.trigger('blur')
      expect(startButton().text()).toBe('Stop')
      await vi.advanceTimersByTimeAsync(1000)
      expect(wrapper.text()).toContain('Generation: 2')

      // Neither does committing the current size again
      await input.trigger('focus')
      await input.setValue('10')
      expect(startButton().text()).toBe('Stop')
      await vi.advanceTimersByTimeAsync(1000)
      expect(wrapper.text()).toContain('Generation: 3')

      // A real resize pauses it, like Random and Clear
      await input.setValue('12')
      expect(wrapper.findAll('.box')).toHaveLength(120)
      expect(startButton().text()).toBe('Start')
      expect(vi.getTimerCount()).toBe(0)
      await vi.advanceTimersByTimeAsync(5000)
      expect(wrapper.text()).toContain('Generation: 0')
    },
  )

  it.each(['Height', 'Width'])(
    'keeps the grid and restores the size when %s is left blank',
    async (label) => {
      const wrapper = mountLifeGame()
      const input = wrapper
        .findAll('.v-text-field')
        .find((field) => field.text().includes(label))!
        .find('input')

      // Set the value by hand: setValue() fires change in the same tick as input,
      // so the blank value would never reach the field's props
      ;(input.element as HTMLInputElement).value = ''
      await input.trigger('input')
      await input.trigger('change')

      expect(wrapper.findAll('.box')).toHaveLength(100)
      expect(liveIndexes(wrapper)).toEqual([12, 23, 31, 32, 33])
      expect((input.element as HTMLInputElement).value).toBe('10')
    },
  )

  it('does not start on an empty board', async () => {
    const wrapper = mountLifeGame()
    const button = (text: string) =>
      wrapper.findAll('button').find((b) => b.text() === text)!
    await button('Clear').trigger('click')

    expect(wrapper.text()).not.toContain(UNCHANGING)
    await button('Start').trigger('click')
    expect(button('Start')).toBeDefined()
    expect(wrapper.text()).toContain('Generation: 0')
    expect(vi.getTimerCount()).toBe(0)
    // Pressing Start did something visible: it says why nothing happened
    expect(
      wrapper
        .find('.unchanging-message')
        .element.parentElement!.getAttribute('role'),
    ).toBe('status')
    expect(wrapper.find('.unchanging-message').text()).toBe(UNCHANGING)

    // Editing the board hides the message again
    await wrapper.findAll('.box')[0].trigger('pointerdown')
    window.dispatchEvent(new PointerEvent('pointerup'))
    expect(wrapper.text()).not.toContain(UNCHANGING)
  })

  it('stops by itself once the board stops changing', async () => {
    const wrapper = mountLifeGame()
    const startButton = () =>
      wrapper.findAll('button').find((b) => /^(Start|Stop)$/.test(b.text()))!

    // In the 10x10 grid, the initial glider hits the bottom-right corner and
    // settles into a 2x2 block (still life) after 27 generations
    await startButton().trigger('click')
    await vi.advanceTimersByTimeAsync(60_000)

    expect(startButton().text()).toBe('Start')
    expect(wrapper.text()).toContain('Generation: 27')
    expect(liveIndexes(wrapper)).toEqual([88, 89, 98, 99])
    expect(vi.getTimerCount()).toBe(0)
    expect(wrapper.text()).toContain(UNCHANGING)
  })

  it('does not show the message while the board keeps changing', async () => {
    const wrapper = mountLifeGame()
    const button = (text: string) =>
      wrapper.findAll('button').find((b) => b.text() === text)!

    await button('Start').trigger('click')
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.text()).not.toContain(UNCHANGING)
  })

  it('advances exactly one generation on Step', async () => {
    const wrapper = mountLifeGame()
    const button = (text: string) =>
      wrapper.findAll('button').find((b) => b.text() === text)!

    await button('Step').trigger('click')
    expect(wrapper.text()).toContain('Generation: 1')
    expect(liveIndexes(wrapper)).toEqual([21, 23, 32, 33, 42])
    expect(button('Start')).toBeDefined()
    expect(vi.getTimerCount()).toBe(0)

    await button('Step').trigger('click')
    expect(wrapper.text()).toContain('Generation: 2')
  })

  it('pauses a running simulation on Step', async () => {
    const wrapper = mountLifeGame()
    const button = (text: string) =>
      wrapper.findAll('button').find((b) => b.text() === text)!

    await button('Start').trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toContain('Generation: 1')

    await button('Step').trigger('click')
    expect(wrapper.text()).toContain('Generation: 2')
    expect(button('Start')).toBeDefined()
    expect(vi.getTimerCount()).toBe(0)

    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.text()).toContain('Generation: 2')
  })

  it('does not count a Step that leaves the board unchanged', async () => {
    const wrapper = mountLifeGame()
    const button = (text: string) =>
      wrapper.findAll('button').find((b) => b.text() === text)!
    await button('Clear').trigger('click')

    await button('Step').trigger('click')
    expect(wrapper.text()).toContain('Generation: 0')
    expect(wrapper.text()).toContain(UNCHANGING)

    await button('Random').trigger('click')
    expect(wrapper.text()).not.toContain(UNCHANGING)
  })

  it.each([
    ['Width', '40', false],
    ['Width', '41', true],
    ['Height', '41', true],
  ])(
    'drops cell borders on large grids (%s = %s: %s)',
    async (label, size, noBorder) => {
      const wrapper = mountLifeGame()
      const input = wrapper
        .findAll('.v-text-field')
        .find((field) => field.text().includes(label))!
        .find('input')
      expect(wrapper.find('.map').classes()).not.toContain('no-border')

      await input.setValue(size)
      expect(wrapper.find('.map').classes().includes('no-border')).toBe(
        noBorder,
      )
    },
  )
  it('exposes cells as toggle buttons with their position and state', () => {
    const wrapper = mountLifeGame()
    const cell = wrapper.findAll('.box')[12]
    expect(cell.element.tagName).toBe('BUTTON')
    expect(cell.attributes('aria-label')).toBe('Row 2, column 3')
    expect(cell.attributes('aria-pressed')).toBe('true')
    expect(wrapper.findAll('.box')[0].attributes('aria-pressed')).toBe('false')
  })

  it('makes the board a single tab stop and moves focus with arrow keys', async () => {
    const wrapper = mount(LifeGame, {
      global: { plugins: [createVuetify()] },
      attachTo: document.body,
    })
    const tabbable = () =>
      wrapper.findAll('.box').filter((b) => b.attributes('tabindex') === '0')
    expect(tabbable()).toHaveLength(1)
    expect(tabbable()[0].attributes('aria-label')).toBe('Row 1, column 1')

    const cells = wrapper.findAll('.box')
    await cells[0].trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cells[1].element)
    await cells[1].trigger('focus')
    await cells[1].trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(cells[11].element)
    await cells[11].trigger('focus')
    expect(tabbable()[0].attributes('aria-label')).toBe('Row 2, column 2')
    // Moving stops at the edges
    await cells[0].trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement).toBe(cells[0].element)
    await cells[0].trigger('keydown', { key: 'End', ctrlKey: true })
    expect(document.activeElement).toBe(cells[99].element)
    wrapper.unmount()
  })

  it('toggles a cell from the keyboard but not twice on a pointer click', async () => {
    const wrapper = mountLifeGame()
    const cell = () => wrapper.findAll('.box')[0]
    // Enter/Space activate a button with a click whose detail is 0
    await cell().trigger('click')
    expect(cell().classes()).toContain('live')
    await cell().trigger('click')
    expect(cell().classes()).toContain('death')

    // A pointer click follows the pointerdown that already toggled the cell
    await cell().trigger('pointerdown')
    window.dispatchEvent(new PointerEvent('pointerup'))
    await cell().trigger('click', { detail: 1 })
    expect(cell().classes()).toContain('live')
  })

  it("doesn't let a held Enter click the cell again on every key repeat", async () => {
    const wrapper = mount(LifeGame, {
      global: { plugins: [createVuetify()] },
      attachTo: document.body,
    })
    const cells = wrapper.findAll('.box')
    const press = (target: Element, init: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        ...init,
      })
      target.dispatchEvent(event)
      return event
    }
    // The first press keeps its default action (the button's click)
    expect(press(cells[0].element, { key: 'Enter' }).defaultPrevented).toBe(
      false,
    )
    expect(press(cells[0].element, { key: ' ' }).defaultPrevented).toBe(false)
    // An auto-repeated Enter is cancelled, so the browser clicks only once
    expect(
      press(cells[0].element, { key: 'Enter', repeat: true }).defaultPrevented,
    ).toBe(true)
    // Arrow keys still repeat
    const arrow = press(cells[0].element, { key: 'ArrowRight', repeat: true })
    expect(arrow.defaultPrevented).toBe(true)
    await wrapper.vm.$nextTick()
    expect(document.activeElement).toBe(cells[1].element)
    wrapper.unmount()
  })

  it('labels the interval slider with its visible label', () => {
    const wrapper = mountLifeGame()
    const label = wrapper.find('#interval-slider-label')
    expect(label.text()).toBe('Generation Interval: 1.0s')
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.attributes('aria-labelledby')).toBe('interval-slider-label')
    expect(thumb.attributes('aria-valuetext')).toBe('1.0s')
  })

  describe('sharing', () => {
    // jsdom has no navigator.clipboard
    const stubClipboard = (writeText: (text: string) => Promise<void>) => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      })
    }

    afterEach(() => {
      window.history.replaceState(null, '', '/')
    })

    it('loads the board from the URL hash', async () => {
      window.history.replaceState(null, '', '/#w=4&h=3&c=QuA')
      const wrapper = mountLifeGame()
      await wrapper.vm.$nextTick()
      expect(wrapper.findAll('.box')).toHaveLength(12)
      expect(liveIndexes(wrapper)).toEqual([1, 6, 8, 9, 10])
      const inputs = wrapper.findAll('input[type="number"]')
      expect((inputs[0].element as HTMLInputElement).value).toBe('3')
      expect((inputs[1].element as HTMLInputElement).value).toBe('4')
    })

    it('loads a shared board opened in the same tab (hashchange)', async () => {
      const wrapper = mountLifeGame()
      try {
        await wrapper
          .findAll('button')
          .find((b) => b.text() === 'Start')!
          .trigger('click')
        // Only the hash changes, so the page isn't reloaded
        window.history.replaceState(null, '', '/#w=4&h=3&c=QuA')
        window.dispatchEvent(new HashChangeEvent('hashchange'))
        await wrapper.vm.$nextTick()
        expect(wrapper.findAll('.box')).toHaveLength(12)
        expect(liveIndexes(wrapper)).toEqual([1, 6, 8, 9, 10])
        expect(wrapper.text()).toContain('Generation: 0')
        expect(
          wrapper.findAll('button').find((b) => b.text() === 'Start'),
        ).toBeDefined()
        expect(vi.getTimerCount()).toBe(0)
      } finally {
        wrapper.unmount()
      }
    })

    it('keeps the glider for a broken link, says so and drops the hash', async () => {
      window.history.replaceState(null, '', '/?x=1#w=4&h=3&c=Q')
      const wrapper = mountLifeGame()
      await wrapper.vm.$nextTick()
      expect(wrapper.findAll('.box')).toHaveLength(100)
      expect(liveIndexes(wrapper)).toEqual([12, 23, 31, 32, 33])
      const message = wrapper.find('.copy-message')
      expect(message.text()).toBe(
        "This link's board couldn't be read; it may have been cut off.",
      )
      expect(message.element.parentElement!.getAttribute('role')).toBe('status')
      expect(window.location.hash).toBe('')
      expect(window.location.pathname + window.location.search).toBe('/?x=1')
    })

    it('keeps the board for a broken link opened in the same tab', async () => {
      const wrapper = mountLifeGame()
      try {
        await wrapper.findAll('.box')[0].trigger('pointerdown')
        window.history.replaceState(null, '', '/#w=10&h=10&c=AAA')
        window.dispatchEvent(new HashChangeEvent('hashchange'))
        await wrapper.vm.$nextTick()
        expect(liveIndexes(wrapper)).toEqual([0, 12, 23, 31, 32, 33])
        expect(wrapper.find('.copy-message').text()).toContain(
          "couldn't be read",
        )
        expect(window.location.hash).toBe('')
        // The next edit clears the message like any other
        await wrapper.findAll('.box')[1].trigger('pointerdown')
        expect(wrapper.find('.copy-message').exists()).toBe(false)
      } finally {
        wrapper.unmount()
      }
    })

    it.each(['#about', '#wrap=1'])(
      'ignores a hash that is not a share link (%s)',
      async (hash) => {
        window.history.replaceState(null, '', `/${hash}`)
        const wrapper = mountLifeGame()
        await wrapper.vm.$nextTick()
        expect(liveIndexes(wrapper)).toEqual([12, 23, 31, 32, 33])
        expect(wrapper.find('.copy-message').exists()).toBe(false)
        expect(window.location.hash).toBe(hash)
      },
    )

    it('copies a link to the current board and says so', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined)
      stubClipboard(writeText)
      try {
        const wrapper = mountLifeGame()
        const copy = wrapper
          .findAll('button')
          .find((b) => b.text() === 'Copy link')!
        await copy.trigger('click')
        await flushPromises()
        const url = writeText.mock.calls[0][0] as string
        expect(window.location.hash).toBe(new URL(url).hash)
        const { grid: board, wrap } = decodeBoard(new URL(url).hash)!
        expect(wrap).toBe(false)
        expect(new URL(url).hash).not.toContain('wrap')
        expect(board).toHaveLength(10)
        expect(
          board.flat().flatMap((cell, index) => (cell === 1 ? [index] : [])),
        ).toEqual(liveIndexes(wrapper))
        expect(wrapper.find('.copy-message').text()).toBe(
          'Link copied to the clipboard.',
        )

        // Editing the board hides the message
        await wrapper.findAll('.box')[0].trigger('pointerdown')
        window.dispatchEvent(new PointerEvent('pointerup'))
        expect(wrapper.find('.copy-message').exists()).toBe(false)
      } finally {
        delete (navigator as { clipboard?: unknown }).clipboard
      }
    })

    it('pauses a running simulation and keeps the copied link', async () => {
      stubClipboard(vi.fn().mockResolvedValue(undefined))
      const wrapper = mountLifeGame()
      try {
        await wrapper
          .findAll('button')
          .find((b) => b.text() === 'Start')!
          .trigger('click')
        await wrapper
          .findAll('button')
          .find((b) => b.text() === 'Copy link')!
          .trigger('click')
        await flushPromises()
        const hash = window.location.hash
        expect(hash).not.toBe('')
        // The button is back to Start and no generation is pending
        expect(
          wrapper.findAll('button').find((b) => b.text() === 'Start'),
        ).toBeDefined()
        expect(vi.getTimerCount()).toBe(0)

        // Default interval is 1.0s; nothing changes after it passes
        vi.advanceTimersByTime(1000)
        await wrapper.vm.$nextTick()
        expect(wrapper.text()).toContain('Generation: 0')
        expect(window.location.hash).toBe(hash)
        expect(wrapper.find('.copy-message').text()).toBe(
          'Link copied to the clipboard.',
        )
      } finally {
        wrapper.unmount()
        delete (navigator as { clipboard?: unknown }).clipboard
      }
    })

    it('drops the hash once the shared board is edited', async () => {
      window.history.replaceState(null, '', '/?x=1#w=4&h=3&c=QuA')
      const wrapper = mountLifeGame()
      await wrapper.vm.$nextTick()
      expect(window.location.hash).toBe('#w=4&h=3&c=QuA')

      await wrapper.findAll('.box')[0].trigger('pointerdown')
      window.dispatchEvent(new PointerEvent('pointerup'))
      expect(window.location.hash).toBe('')
      // Only the hash goes; the path and query stay
      expect(window.location.pathname + window.location.search).toBe('/?x=1')
      // Dropping it doesn't reload the board through hashchange
      expect(liveIndexes(wrapper)).toEqual([0, 1, 6, 8, 9, 10])
    })

    it.each([
      [
        'Step',
        (wrapper: ReturnType<typeof mountLifeGame>) =>
          wrapper
            .findAll('button')
            .find((b) => b.text() === 'Step')!
            .trigger('click'),
      ],
      [
        'Random',
        (wrapper: ReturnType<typeof mountLifeGame>) =>
          wrapper
            .findAll('button')
            .find((b) => b.text() === 'Random')!
            .trigger('click'),
      ],
      [
        'Clear',
        (wrapper: ReturnType<typeof mountLifeGame>) =>
          wrapper
            .findAll('button')
            .find((b) => b.text() === 'Clear')!
            .trigger('click'),
      ],
      [
        'a resize',
        async (wrapper: ReturnType<typeof mountLifeGame>) => {
          const input = wrapper.findAll('input[type="number"]')[0]
          await input.setValue('5')
          await input.trigger('change')
        },
      ],
    ])('drops the hash after %s', async (_, act) => {
      window.history.replaceState(null, '', '/#w=4&h=3&c=QuA')
      const wrapper = mountLifeGame()
      await wrapper.vm.$nextTick()
      await act(wrapper)
      expect(window.location.hash).toBe('')
    })

    it('keeps the hash when the same size is committed', async () => {
      window.history.replaceState(null, '', '/#w=4&h=3&c=QuA')
      const wrapper = mountLifeGame()
      await wrapper.vm.$nextTick()
      await wrapper.findAll('input[type="number"]')[0].trigger('change')
      expect(window.location.hash).toBe('#w=4&h=3&c=QuA')
    })

    it('drops the copied hash once the board changes', async () => {
      stubClipboard(vi.fn().mockResolvedValue(undefined))
      try {
        const wrapper = mountLifeGame()
        await wrapper
          .findAll('button')
          .find((b) => b.text() === 'Copy link')!
          .trigger('click')
        await flushPromises()
        expect(window.location.hash).not.toBe('')
        await wrapper
          .findAll('button')
          .find((b) => b.text() === 'Step')!
          .trigger('click')
        expect(window.location.hash).toBe('')
      } finally {
        delete (navigator as { clipboard?: unknown }).clipboard
      }
    })

    it('loads Wrap edges from the URL hash', async () => {
      window.history.replaceState(null, '', '/#w=4&h=3&c=QuA&wrap=1')
      const wrapper = mountLifeGame()
      await wrapper.vm.$nextTick()
      expect(liveIndexes(wrapper)).toEqual([1, 6, 8, 9, 10])
      expect(wrapSwitchOf(wrapper).element.checked).toBe(true)
      // Loading it leaves the hash as it was
      expect(window.location.hash).toBe('#w=4&h=3&c=QuA&wrap=1')

      // A link without it (opened in the same tab) turns it off again
      window.history.replaceState(null, '', '/#w=4&h=3&c=QuA')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      await wrapper.vm.$nextTick()
      expect(wrapSwitchOf(wrapper).element.checked).toBe(false)
      expect(window.location.hash).toBe('#w=4&h=3&c=QuA')
    })

    it('wraps a shared torus board on the next generation', async () => {
      // A blinker standing in column 0 of a 3x3 board: on a torus every cell
      // has the same neighbors, so it fills the board instead of dying out
      window.history.replaceState(
        null,
        '',
        `/#${encodeBoard(
          [
            [1, 0, 0],
            [1, 0, 0],
            [1, 0, 0],
          ],
          true,
        )}`,
      )
      const wrapper = mountLifeGame()
      await wrapper.vm.$nextTick()
      await wrapper
        .findAll('button')
        .find((b) => b.text() === 'Step')!
        .trigger('click')
      expect(liveIndexes(wrapper)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    })

    it('carries Wrap edges in the copied link', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined)
      stubClipboard(writeText)
      try {
        const wrapper = mountLifeGame()
        await wrapSwitchOf(wrapper).setValue(true)
        await wrapper
          .findAll('button')
          .find((b) => b.text() === 'Copy link')!
          .trigger('click')
        await flushPromises()
        const hash = new URL(writeText.mock.calls[0][0] as string).hash
        expect(hash).toMatch(/&wrap=1$/)
        expect(decodeBoard(hash)!.wrap).toBe(true)
        expect(window.location.hash).toBe(hash)
      } finally {
        delete (navigator as { clipboard?: unknown }).clipboard
      }
    })

    it('rewrites the hash when Wrap edges is switched', async () => {
      stubClipboard(vi.fn().mockResolvedValue(undefined))
      try {
        window.history.replaceState(null, '', '/?x=1#w=4&h=3&c=QuA')
        const wrapper = mountLifeGame()
        await wrapper.vm.$nextTick()
        await wrapper
          .findAll('button')
          .find((b) => b.text() === 'Copy link')!
          .trigger('click')
        await flushPromises()
        expect(wrapper.find('.copy-message').exists()).toBe(true)

        await wrapSwitchOf(wrapper).setValue(true)
        expect(window.location.hash).toBe('#w=4&h=3&c=QuA&wrap=1')
        expect(window.location.pathname + window.location.search).toBe('/?x=1')
        // The copied link no longer matches the setting
        expect(wrapper.find('.copy-message').exists()).toBe(false)
        // The board itself stays
        expect(liveIndexes(wrapper)).toEqual([1, 6, 8, 9, 10])

        await wrapSwitchOf(wrapper).setValue(false)
        expect(window.location.hash).toBe('#w=4&h=3&c=QuA')
      } finally {
        delete (navigator as { clipboard?: unknown }).clipboard
      }
    })

    it('adds no hash when Wrap edges is switched without one', async () => {
      const wrapper = mountLifeGame()
      await wrapSwitchOf(wrapper).setValue(true)
      expect(window.location.hash).toBe('')
    })

    it('says so when the clipboard is unavailable', async () => {
      stubClipboard(vi.fn().mockRejectedValue(new Error('denied')))
      try {
        const wrapper = mountLifeGame()
        const copy = wrapper
          .findAll('button')
          .find((b) => b.text() === 'Copy link')!
        await copy.trigger('click')
        await flushPromises()
        expect(wrapper.find('.copy-message').text()).toContain("Couldn't copy")
      } finally {
        delete (navigator as { clipboard?: unknown }).clipboard
      }
    })
  })

  describe('wrap edges', () => {
    const wrapSwitch = (wrapper: ReturnType<typeof mountLifeGame>) =>
      wrapper.find<HTMLInputElement>('.v-switch input[type="checkbox"]')

    it('labels the switch and starts off', () => {
      const wrapper = mountLifeGame()
      const input = wrapSwitch(wrapper)
      expect(input.element.checked).toBe(false)
      const label = wrapper.find(`label[for="${input.attributes('id')}"]`)
      expect(label.text()).toBe('Wrap edges')
    })

    it('wraps a blinker across the edge while on, without a second loop', async () => {
      const wrapper = mountLifeGame()
      const button = (text: string) =>
        wrapper.findAll('button').find((b) => b.text() === text)!
      // A blinker standing in column 0, rows 4-6
      await button('Clear').trigger('click')
      for (const index of [40, 50, 60]) {
        await wrapper.findAll('.box')[index].trigger('pointerdown')
        window.dispatchEvent(new PointerEvent('pointerup'))
      }

      await button('Start').trigger('click')
      // Turned on while running: the next generation already wraps
      await wrapSwitch(wrapper).setValue(true)
      expect(vi.getTimerCount()).toBe(1)
      await vi.advanceTimersByTimeAsync(1000)
      // Horizontal, through the left edge to column 9
      expect(liveIndexes(wrapper)).toEqual([50, 51, 59])
      expect(vi.getTimerCount()).toBe(1)

      // Turned off: the cell beyond the edge no longer counts
      await wrapSwitch(wrapper).setValue(false)
      await vi.advanceTimersByTimeAsync(1000)
      expect(liveIndexes(wrapper)).toEqual([])
      expect(wrapper.text()).toContain('Generation: 2')
    })

    it('hides the "no longer changing" message when switched', async () => {
      const wrapper = mountLifeGame()
      const button = (text: string) =>
        wrapper.findAll('button').find((b) => b.text() === text)!
      await button('Clear').trigger('click')
      await button('Step').trigger('click')
      expect(wrapper.text()).toContain(UNCHANGING)
      await wrapSwitch(wrapper).setValue(true)
      expect(wrapper.text()).not.toContain(UNCHANGING)
    })
  })

  describe('presets', () => {
    const select = (wrapper: ReturnType<typeof mountLifeGame>, id: string) =>
      wrapper.findComponent({ name: 'VSelect' }).setValue(id)
    const place = (wrapper: ReturnType<typeof mountLifeGame>) =>
      wrapper
        .findAll('button')
        .find((b) => b.text() === 'Place')!
        .trigger('click')

    it('labels the pattern select', () => {
      const wrapper = mountLifeGame()
      expect(wrapper.findComponent({ name: 'VSelect' }).text()).toContain(
        'Pattern',
      )
    })

    it('clears the board and places the pattern in the middle', async () => {
      const wrapper = mountLifeGame()
      await select(wrapper, 'blinker')
      await place(wrapper)
      expect(wrapper.findAll('.box')).toHaveLength(100)
      // Rows 0-9, columns 0-9: centered on row 4, columns 3-5
      expect(liveIndexes(wrapper)).toEqual([43, 44, 45])
    })

    it('grows a board too small for the pattern', async () => {
      const wrapper = mountLifeGame()
      const field = (label: string) =>
        wrapper
          .findAll('.v-text-field')
          .find((f) => f.text().includes(label))!
          .find<HTMLInputElement>('input')
      await select(wrapper, 'gosper-glider-gun')
      await place(wrapper)
      // 36x9 plus a 2-cell margin on the too-small side only
      expect(wrapper.findAll('.box')).toHaveLength(10 * 40)
      expect(liveIndexes(wrapper)).toHaveLength(36)
      expect(field('Height').element.value).toBe('10')
      expect(field('Width').element.value).toBe('40')
    })

    it('stops the simulation, resets the counter and drops the shared link', async () => {
      window.history.replaceState(null, '', '/#not-a-board')
      try {
        const wrapper = mountLifeGame()
        const startButton = () =>
          wrapper
            .findAll('button')
            .find((b) => /^(Start|Stop)$/.test(b.text()))!
        await startButton().trigger('click')
        await vi.advanceTimersByTimeAsync(1000)
        expect(wrapper.text()).toContain('Generation: 1')

        await select(wrapper, 'pulsar')
        await place(wrapper)
        expect(startButton().text()).toBe('Start')
        expect(vi.getTimerCount()).toBe(0)
        expect(wrapper.text()).toContain('Generation: 0')
        expect(window.location.hash).toBe('')
        expect(wrapper.findAll('.box')).toHaveLength(17 * 17)
        expect(liveIndexes(wrapper)).toHaveLength(48)
      } finally {
        window.history.replaceState(null, '', '/')
      }
    })
  })

  // Reset: back to the generation 0 board (#100)
  describe('reset', () => {
    const button = (wrapper: ReturnType<typeof mountLifeGame>, text: RegExp) =>
      wrapper.findAll('button').find((b) => text.test(b.text()))!
    const resetButton = (wrapper: ReturnType<typeof mountLifeGame>) =>
      button(wrapper, /^Reset$/)
    const GLIDER = [12, 23, 31, 32, 33]

    it('is disabled at generation 0', () => {
      const wrapper = mountLifeGame()
      expect(resetButton(wrapper).attributes('disabled')).toBeDefined()
    })

    it('stops the simulation and brings back the board it started from', async () => {
      const wrapper = mountLifeGame({ attachTo: document.body })
      try {
        // Draw something of our own first: the glider plus one cell
        await wrapper.findAll('.box')[99].trigger('pointerdown')
        window.dispatchEvent(new PointerEvent('pointerup'))
        const drawn = [...GLIDER, 99]
        expect(liveIndexes(wrapper)).toEqual(drawn)

        await button(wrapper, /^Start$/).trigger('click')
        await vi.advanceTimersByTimeAsync(3000)
        expect(wrapper.text()).toContain('Generation: 3')
        expect(resetButton(wrapper).attributes('disabled')).toBeUndefined()

        await resetButton(wrapper).trigger('click')
        expect(liveIndexes(wrapper)).toEqual(drawn)
        expect(wrapper.text()).toContain('Generation: 0')
        expect(button(wrapper, /^(Start|Stop)$/).text()).toBe('Start')
        expect(vi.getTimerCount()).toBe(0)
        expect(resetButton(wrapper).attributes('disabled')).toBeDefined()
        // Focus goes to Start instead of the now disabled button
        expect(document.activeElement).toBe(button(wrapper, /^Start$/).element)
        // And it runs the same way again
        await button(wrapper, /^Step$/).trigger('click')
        expect(liveIndexes(wrapper)).toEqual([21, 23, 32, 33, 42])
      } finally {
        wrapper.unmount()
      }
    })

    it('keeps Wrap edges and resets a board stepped after Reset again', async () => {
      const wrapper = mountLifeGame()
      await wrapSwitchOf(wrapper).setValue(true)
      await button(wrapper, /^Step$/).trigger('click')
      await button(wrapper, /^Step$/).trigger('click')
      await resetButton(wrapper).trigger('click')
      expect(liveIndexes(wrapper)).toEqual(GLIDER)
      expect(wrapSwitchOf(wrapper).element.checked).toBe(true)
      await button(wrapper, /^Step$/).trigger('click')
      await resetButton(wrapper).trigger('click')
      expect(liveIndexes(wrapper)).toEqual(GLIDER)
    })

    it('goes back to the board edited at generation 0, not an earlier one', async () => {
      const wrapper = mountLifeGame()
      await button(wrapper, /^Step$/).trigger('click')
      await button(wrapper, /^Clear$/).trigger('click')
      expect(resetButton(wrapper).attributes('disabled')).toBeDefined()
      await wrapper.findAll('.box')[44].trigger('pointerdown')
      await wrapper.findAll('.box')[45].trigger('pointermove')
      await wrapper.findAll('.box')[46].trigger('pointermove')
      window.dispatchEvent(new PointerEvent('pointerup'))
      expect(liveIndexes(wrapper)).toEqual([44, 45, 46])

      await button(wrapper, /^Step$/).trigger('click')
      expect(liveIndexes(wrapper)).toEqual([35, 45, 55])
      await resetButton(wrapper).trigger('click')
      expect(liveIndexes(wrapper)).toEqual([44, 45, 46])
    })

    it('drops the shared link hash, since the board changes', async () => {
      window.history.replaceState(null, '', '/')
      try {
        const wrapper = mountLifeGame()
        await button(wrapper, /^Step$/).trigger('click')
        window.history.replaceState(null, '', '/#w=1')
        await resetButton(wrapper).trigger('click')
        expect(window.location.hash).toBe('')
      } finally {
        window.history.replaceState(null, '', '/')
      }
    })
  })

  // RLE import/export (#101)
  describe('rle', () => {
    const button = (wrapper: ReturnType<typeof mountLifeGame>, text: string) =>
      wrapper.findAll('button').find((b) => b.text() === text)!
    const rleField = (wrapper: ReturnType<typeof mountLifeGame>) =>
      wrapper.find<HTMLTextAreaElement>('.rle-input textarea')
    const load = async (
      wrapper: ReturnType<typeof mountLifeGame>,
      text: string,
    ) => {
      await rleField(wrapper).setValue(text)
      await button(wrapper, 'Load RLE').trigger('click')
    }
    const stubClipboard = (writeText: (text: string) => Promise<void>) => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      })
    }

    afterEach(() => {
      delete (navigator as { clipboard?: unknown }).clipboard
      window.history.replaceState(null, '', '/')
    })

    it('labels the RLE field with a visible label and aria-label', () => {
      const wrapper = mountLifeGame()
      const textarea = rleField(wrapper)
      expect(textarea.attributes('aria-label')).toBe('RLE pattern')
      const label = wrapper.find(`label[for="${textarea.attributes('id')}"]`)
      expect(label.text()).toBe('RLE pattern')
    })

    it('places a pasted pattern in the middle like a preset', async () => {
      const wrapper = mountLifeGame()
      await load(wrapper, '#N Blinker\nx = 3, y = 1, rule = B3/S23\n3o!')
      expect(wrapper.findAll('.box')).toHaveLength(100)
      expect(liveIndexes(wrapper)).toEqual([43, 44, 45])
      expect(wrapper.find('.rle-message').text()).toBe('Loaded a 3×1 pattern.')
    })

    it('grows a board too small for the pattern', async () => {
      const wrapper = mountLifeGame()
      await load(wrapper, 'x = 20, y = 3\n20o$$20o!')
      expect(wrapper.findAll('.box')).toHaveLength(10 * 24)
      expect(liveIndexes(wrapper)).toHaveLength(40)
      const inputs = wrapper.findAll<HTMLInputElement>('input[type="number"]')
      expect(inputs[0].element.value).toBe('10')
      expect(inputs[1].element.value).toBe('24')
    })

    it('stops the simulation, resets the counter and drops the shared link', async () => {
      const wrapper = mountLifeGame()
      await button(wrapper, 'Start').trigger('click')
      await vi.advanceTimersByTimeAsync(1000)
      expect(wrapper.text()).toContain('Generation: 1')
      window.history.replaceState(null, '', '/#w=4&h=3&c=QuA')

      await load(wrapper, 'bo$2bo$3o!')
      expect(button(wrapper, 'Start')).toBeDefined()
      expect(vi.getTimerCount()).toBe(0)
      expect(wrapper.text()).toContain('Generation: 0')
      expect(window.location.hash).toBe('')
    })

    it('reports invalid input and keeps the board', async () => {
      const wrapper = mountLifeGame()
      await load(wrapper, 'x = 3, y = 3, rule = B36/S23\nbo$2bo$3o!')
      expect(liveIndexes(wrapper)).toEqual([12, 23, 31, 32, 33])
      const message = wrapper.find('.rle-message')
      expect(message.text()).toContain("Couldn't load the pattern")
      expect(message.text()).toContain('B36/S23')
      expect(message.element.parentElement!.getAttribute('role')).toBe('status')

      // Editing the text hides the message
      await rleField(wrapper).setValue('bo$2bo$3o!')
      expect(wrapper.find('.rle-message').exists()).toBe(false)
    })

    it('hides the message once the board changes', async () => {
      const wrapper = mountLifeGame()
      await load(wrapper, 'bo$2bo$3o!')
      expect(wrapper.find('.rle-message').text()).toBe('Loaded a 3×3 pattern.')
      await button(wrapper, 'Clear').trigger('click')
      expect(wrapper.find('.rle-message').exists()).toBe(false)

      // An error is hidden too, e.g. by placing a preset
      await load(wrapper, 'x = 3, y = 3, rule = B36/S23\nbo$2bo$3o!')
      expect(wrapper.find('.rle-message').text()).toContain(
        "Couldn't load the pattern",
      )
      await wrapper.findComponent({ name: 'VSelect' }).setValue('pulsar')
      await button(wrapper, 'Place').trigger('click')
      expect(wrapper.find('.rle-message').exists()).toBe(false)

      // And by opening a shared board in the same tab
      await load(wrapper, 'bo$2bo$3o!')
      expect(wrapper.find('.rle-message').exists()).toBe(true)
      window.history.replaceState(null, '', '/#w=4&h=3&c=QuA')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.rle-message').exists()).toBe(false)
    })

    it('copies the board as RLE and says so', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined)
      stubClipboard(writeText)
      const wrapper = mountLifeGame()
      await button(wrapper, 'Start').trigger('click')
      await button(wrapper, 'Copy RLE').trigger('click')
      await flushPromises()
      // Paused, so the copied pattern is the board on screen
      expect(vi.getTimerCount()).toBe(0)
      expect(writeText).toHaveBeenCalledWith(
        'x = 3, y = 3, rule = B3/S23\nbo$2bo$3o!\n',
      )
      expect(wrapper.find('.copy-message').text()).toBe(
        'RLE copied to the clipboard.',
      )

      // Editing the board hides the message
      await wrapper.findAll('.box')[0].trigger('pointerdown')
      window.dispatchEvent(new PointerEvent('pointerup'))
      expect(wrapper.find('.copy-message').exists()).toBe(false)
    })

    it('puts the RLE in the field when the clipboard is unavailable', async () => {
      stubClipboard(vi.fn().mockRejectedValue(new Error('denied')))
      const wrapper = mountLifeGame()
      await button(wrapper, 'Copy RLE').trigger('click')
      await flushPromises()
      expect(wrapper.find('.copy-message').text()).toContain("Couldn't copy")
      expect(rleField(wrapper).element.value).toBe(
        'x = 3, y = 3, rule = B3/S23\nbo$2bo$3o!\n',
      )
    })

    it('loads a copied board back unchanged', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined)
      stubClipboard(writeText)
      const wrapper = mountLifeGame()
      await button(wrapper, 'Random').trigger('click')
      const before = liveIndexes(wrapper).length
      await button(wrapper, 'Copy RLE').trigger('click')
      await flushPromises()
      await load(wrapper, writeText.mock.calls[0][0] as string)
      expect(liveIndexes(wrapper)).toHaveLength(before)
    })
  })

  // GA4 events (#94): window.gtag exists only on the production host
  describe('analytics', () => {
    const gtag = vi.fn()
    const sentEvents = () =>
      gtag.mock.calls.map(([, name, params]) => ({ name, params }))
    const button = (wrapper: ReturnType<typeof mountLifeGame>, text: string) =>
      wrapper.findAll('button').find((b) => b.text() === text)!

    beforeEach(() => {
      gtag.mockReset()
      window.gtag = gtag
    })

    afterEach(() => {
      delete window.gtag
      window.history.replaceState(null, '', '/')
    })

    it('sends nothing on load without a shared board, or on edits', async () => {
      const wrapper = mountLifeGame()
      await wrapper.findAll('.box')[0].trigger('pointerdown')
      window.dispatchEvent(new PointerEvent('pointerup'))
      await button(wrapper, 'Step').trigger('click')
      await button(wrapper, 'Random').trigger('click')
      await button(wrapper, 'Clear').trigger('click')
      expect(gtag).not.toHaveBeenCalled()
    })

    it('sends lg_start only when Start runs the simulation', async () => {
      const wrapper = mountLifeGame()
      try {
        await wrapper.find('.v-switch input[type="checkbox"]').setValue(true)
        await button(wrapper, 'Start').trigger('click')
        expect(sentEvents()).toEqual([
          { name: 'lg_start', params: { width: 10, height: 10, wrap: true } },
        ])
        // Stop is not counted
        await button(wrapper, 'Stop').trigger('click')
        expect(gtag).toHaveBeenCalledTimes(1)
        // Nor is a Start on a board that no longer changes
        await button(wrapper, 'Clear').trigger('click')
        await button(wrapper, 'Start').trigger('click')
        expect(wrapper.text()).toContain('The board is no longer changing.')
        expect(gtag).toHaveBeenCalledTimes(1)
      } finally {
        wrapper.unmount()
      }
    })

    it('sends lg_place_pattern with the preset id', async () => {
      const wrapper = mountLifeGame()
      await wrapper.findComponent({ name: 'VSelect' }).setValue('pulsar')
      await button(wrapper, 'Place').trigger('click')
      expect(sentEvents()).toEqual([
        { name: 'lg_place_pattern', params: { pattern: 'pulsar' } },
      ])
    })

    it('sends lg_copy_link with whether the clipboard took it', async () => {
      const stub = (writeText: () => Promise<void>) =>
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText },
          configurable: true,
        })
      try {
        const wrapper = mountLifeGame()
        stub(() => Promise.resolve())
        await button(wrapper, 'Copy link').trigger('click')
        await flushPromises()
        stub(() => Promise.reject(new Error('denied')))
        await button(wrapper, 'Copy link').trigger('click')
        await flushPromises()
        expect(sentEvents()).toEqual([
          { name: 'lg_copy_link', params: { success: true } },
          { name: 'lg_copy_link', params: { success: false } },
        ])
      } finally {
        delete (navigator as { clipboard?: unknown }).clipboard
      }
    })

    it('sends lg_open_shared with the size only, not the cells', async () => {
      window.history.replaceState(null, '', '/#w=4&h=3&c=QuA&wrap=1')
      const wrapper = mountLifeGame()
      await wrapper.vm.$nextTick()
      expect(sentEvents()).toEqual([
        { name: 'lg_open_shared', params: { width: 4, height: 3, wrap: true } },
      ])
      // A shared link opened in the same tab is counted too
      window.history.replaceState(null, '', '/#w=4&h=3&c=QuA')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      await wrapper.vm.$nextTick()
      expect(sentEvents()[1]).toEqual({
        name: 'lg_open_shared',
        params: { width: 4, height: 3, wrap: false },
      })
      wrapper.unmount()
    })

    it('sends nothing for an invalid hash', () => {
      window.history.replaceState(null, '', '/#w=4&h=3&c=Q')
      mountLifeGame()
      expect(gtag).not.toHaveBeenCalled()
    })
  })
})
