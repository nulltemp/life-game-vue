import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import AboutGame from '@/components/AboutGame.vue'

// Mock CSS
vi.mock('*.css', () => ({}))
vi.mock('vuetify/styles', () => ({}))

describe('AboutGame.vue', () => {
  // Kept in sync with README.md's "How to Play"
  it('explains the generation interval slider, Home/End and what pauses the simulation in "How to play"', () => {
    const wrapper = mount(AboutGame, {
      global: { plugins: [createVuetify()] },
    })
    const howToPlay = wrapper.findAll('ul')[1].text()
    expect(howToPlay).toContain('generation interval with the slider')
    expect(howToPlay).toContain('Home/End')
    expect(howToPlay).toContain('pauses a running simulation')
    // Resizing pauses it too (#71)
    expect(howToPlay).toMatch(/resize the grid[^.]*pauses a running simulation/)
  })
})
