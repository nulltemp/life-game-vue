import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import Note from '@/components/Note.vue'

// Mock CSS
vi.mock('*.css', () => ({}))

const LINKS = [
  { text: 'View on GitHub', href: 'https://github.com/nulltemp/life-game-vue' },
  { text: 'Support on Ko-fi', href: 'https://ko-fi.com/nulltemp' },
]

describe('Note.vue', () => {
  it('renders the GitHub and Ko-fi links opening safely in a new tab', () => {
    const wrapper = mount(Note, {
      global: { plugins: [createVuetify()] },
    })

    const anchors = wrapper.findAll('a')
    // The two external links plus the Privacy Policy link
    expect(anchors).toHaveLength(LINKS.length + 1)

    for (const { text, href } of LINKS) {
      const anchor = anchors.find((a) => a.text().includes(text))
      expect(anchor, text).toBeDefined()
      expect(anchor!.attributes('href')).toBe(href)
      expect(anchor!.attributes('target')).toBe('_blank')
      expect(anchor!.attributes('rel')?.split(/\s+/)).toContain('noopener')
      // Says it opens in a new tab: hidden text for screen readers (#72)...
      const srOnly = anchor!.find('.d-sr-only')
      expect(srOnly.exists(), text).toBe(true)
      expect(srOnly.text()).toBe('(opens in a new tab)')
      expect(anchor!.text()).toContain('opens in a new tab')
      // ...and an icon that screen readers skip
      const icon = anchor!.find('.v-icon')
      expect(icon.exists(), text).toBe(true)
      expect(icon.attributes('aria-hidden')).toBe('true')
      expect(icon.find('svg path').attributes('d')).toBeTruthy()
    }

    wrapper.unmount()
  })

  it("links to this site's own privacy policy in the same tab", () => {
    const wrapper = mount(Note, {
      global: { plugins: [createVuetify()] },
    })

    const anchor = wrapper
      .findAll('a')
      .find((a) => a.text() === 'Privacy Policy')
    expect(anchor).toBeDefined()
    expect(anchor!.attributes('href')).toBe('/privacy/')
    expect(anchor!.attributes('target')).toBeUndefined()

    wrapper.unmount()
  })
})
