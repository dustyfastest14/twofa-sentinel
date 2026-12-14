import { defineStore } from 'pinia'

const STORAGE_KEY = 'twofa-theme'
const MODES = ['dark', 'light', 'system']
const DARK_META = '#090a0f'
const LIGHT_META = '#f4f6fb'

/**
 * Theme mode state. The single source of truth for the rendered theme is the
 * `dark` class on the <html> element: present = dark, absent = light.
 * PrimeVue's theme system reads that class (via darkModeSelector: '.dark')
 * and our handwritten styles read the CSS variables defined in theme.css.
 */
export const useThemeStore = defineStore('theme', {
  state: () => ({
    mode: 'dark'
  }),

  getters: {
    resolvedIsDark: (state) => {
      if (state.mode === 'system') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches
      }
      return state.mode === 'dark'
    }
  },

  actions: {
    /**
     * Apply the current mode to the DOM: toggle the `dark` class on <html>
     * and update the browser-chrome theme-color meta tag.
     */
    apply() {
      const dark = this.resolvedIsDark
      const root = document.documentElement
      if (dark) {
        root.classList.add('dark')
      } else {
        root.classList.remove('dark')
      }
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) {
        meta.setAttribute('content', dark ? DARK_META : LIGHT_META)
      }
    },

    /**
     * Restore persisted mode (defaulting to dark) and start watching system
     * preference changes so "system" mode stays in sync.
     */
    init() {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved && MODES.includes(saved)) {
        this.mode = saved
      }
      this.apply()

      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      const onChange = () => {
        if (this.mode === 'system') this.apply()
      }
      if (mq.addEventListener) {
        mq.addEventListener('change', onChange)
      } else if (mq.addListener) {
        mq.addListener(onChange)
      }
    },

    setMode(mode) {
      if (!MODES.includes(mode)) return
      this.mode = mode
      localStorage.setItem(STORAGE_KEY, mode)
      this.apply()
    },

    /** Cycle dark -> light -> system -> dark. */
    cycle() {
      const next = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]
      this.setMode(next)
    }
  }
})
