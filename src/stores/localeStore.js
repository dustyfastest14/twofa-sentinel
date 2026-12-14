import { defineStore } from 'pinia'
import { storeToRefs } from 'pinia'
import { en } from '@/locales/en.js'

const STORAGE_KEY = 'twofa-locale'

/**
 * Minimal i18n store. The dictionary is keyed by the Chinese source string
 * (which doubles as the fallback), so any key missing from the English map
 * simply renders its original Chinese text.
 */
export const useLocaleStore = defineStore('locale', {
  state: () => ({
    locale: 'zh'
  }),

  getters: {
    isEn: (state) => state.locale === 'en',
    t: (state) => (key, params) => {
      let s = state.locale === 'en' ? (en[key] ?? key) : key
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          s = s.replaceAll(`{${k}}`, String(v))
        }
      }
      return s
    }
  },

  actions: {
    init() {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved === 'en' || saved === 'zh') {
        this.locale = saved
      }
    },
    setLocale(locale) {
      if (locale !== 'zh' && locale !== 'en') return
      this.locale = locale
      localStorage.setItem(STORAGE_KEY, locale)
    },
    toggle() {
      this.setLocale(this.locale === 'zh' ? 'en' : 'zh')
    }
  }
})

// Re-export a convenience composable used in components.
export function useI18n() {
  const store = useLocaleStore()
  const { locale } = storeToRefs(store)
  return { t: store.t, locale, isEn: store.isEn, toggle: store.toggle, init: store.init }
}
