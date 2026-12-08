import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import AboutGame from '@/components/AboutGame.vue'

// Mock CSS
vi.mock('*.css', () => ({}))
vi.mock('vuetify/styles', () => ({}))

describe('AboutGame.vue', () => {
  // Kept in sync with README.md's "How to Play"
  it('explains the generation interval slider, Home/End, presets, Wrap edges (also in share links), Reset, RLE and what pauses the simulation in "How to play"', () => {
    const wrapper = mount(AboutGame, {
      global: { plugins: [createVuetify()] },
    })
    const howToPlay = wrapper.findAll('ul')[1].text()
    expect(howToPlay).toContain('generation interval with the slider')
    expect(howToPlay).toContain('Home/End')
    expect(howToPlay).toContain('pauses a running simulation')
    // Resizing pauses it too (#71)
    expect(howToPlay).toMatch(/resize the grid[^.]*pauses a running simulation/)
    // Presets and wrapping (#23)
    expect(howToPlay).toContain('press Place')
    expect(howToPlay).toMatch(/Place[^.]*grows to fit/)
    expect(howToPlay).toContain('Wrap edges')
    // Share links carry Wrap edges (#75)
    expect(howToPlay).toMatch(/Copy link[^.]*Wrap\s+edges setting/)
    // Reset back to generation 0 (#100)
    expect(howToPlay).toMatch(/Reset[^.]*generation 0/)
    // RLE import and export (#101)
    expect(howToPlay).toMatch(/RLE[^.]*Load RLE/)
    expect(howToPlay).toContain('Copy RLE')
  })
})
