import { defineStore } from 'pinia'

const STORAGE_KEY = 'totp-tokens'

/**
 * Normalize an algorithm string to a canonical hyphenated form.
 * Accepts 'SHA-1', 'SHA1', 'SHA-256', 'SHA256', 'SHA-512', 'SHA512'
 * (case-insensitive) and falls back to 'SHA-1' when unknown.
 */
function normalizeAlgorithm(algo) {
  const a = String(algo || 'SHA-1').toUpperCase().replace(/[-_]/g, '')
  if (a === 'SHA256') return 'SHA-256'
  if (a === 'SHA512') return 'SHA-512'
  return 'SHA-1'
}

/**
 * Normalize a secret: uppercase and strip whitespace.
 */
function normalizeSecret(secret) {
  return String(secret || '').replace(/\s/g, '').toUpperCase()
}

export const useTokenStore = defineStore('tokens', {
  state: () => ({
    tokens: []
  }),

  getters: {
    tokenCount: (state) => state.tokens.length,
    getTokenById: (state) => (id) => state.tokens.find(t => t.id === id),
    groupList: (state) => {
      const groups = new Set()
      for (const t of state.tokens) {
        if (t.group && t.group.trim()) groups.add(t.group.trim())
      }
      return [...groups]
    },
    groupCount: (state) => (group) => state.tokens.filter(t => (t.group || '').trim() === group).length
  },

  actions: {
    /**
     * Load tokens from localStorage
     */
    loadFromStorage() {
      try {
        const stored = localStorage.getItem(STORAGE_KEY)
        if (stored) {
          this.tokens = JSON.parse(stored)
        }
      } catch (e) {
        console.error('Failed to load tokens from storage:', e)
        this.tokens = []
      }
    },

    /**
     * Save tokens to localStorage
     */
    saveToStorage() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.tokens))
      } catch (e) {
        console.error('Failed to save tokens to storage:', e)
      }
    },

    /**
     * Add a new token
     */
    addToken(token) {
      const newToken = {
        id: crypto.randomUUID(),
        name: token.name || 'Unnamed',
        secret: normalizeSecret(token.secret),
        algorithm: normalizeAlgorithm(token.algorithm),
        digits: token.digits || 6,
        period: token.period || 30,
        group: token.group || '',
        createdAt: Date.now()
      }
      this.tokens.push(newToken)
      this.saveToStorage()
      return newToken
    },

    /**
     * Update an existing token
     */
    updateToken(id, updates) {
      const index = this.tokens.findIndex(t => t.id === id)
      if (index !== -1) {
        // Normalize secret and algorithm if provided
        if (updates.secret) {
          updates.secret = normalizeSecret(updates.secret)
        }
        if (updates.algorithm) {
          updates.algorithm = normalizeAlgorithm(updates.algorithm)
        }
        this.tokens[index] = { ...this.tokens[index], ...updates }
        this.saveToStorage()
        return this.tokens[index]
      }
      return null
    },

    /**
     * Delete a token by ID
     */
    deleteToken(id) {
      const index = this.tokens.findIndex(t => t.id === id)
      if (index !== -1) {
        this.tokens.splice(index, 1)
        this.saveToStorage()
        return true
      }
      return false
    },

    /**
     * Delete all tokens
     */
    deleteAllTokens() {
      this.tokens = []
      this.saveToStorage()
    },

    /**
     * Build an otpauth:// TOTP URI for a token
     */
    getOtpauthUri(token) {
      if (!token || !token.secret) return ''
      const name = token.name || 'Unnamed'
      const label = encodeURIComponent(name)
      // Clean secret (uppercase, strip whitespace and padding)
      const cleanSecret = token.secret.toUpperCase().replace(/\s+/g, '').replace(/=+$/, '')
      
      // Google Authenticator strictly requires 'SHA1', 'SHA256', 'SHA512' without hyphens
      let algo = (token.algorithm || 'SHA1').toUpperCase().replace('-', '')
      if (algo !== 'SHA1' && algo !== 'SHA256' && algo !== 'SHA512') {
        algo = 'SHA1'
      }

      const digits = parseInt(token.digits, 10) || 6
      const period = parseInt(token.period, 10) || 30

      const params = new URLSearchParams()
      params.set('secret', cleanSecret)
      
      // If name has a colon (Issuer: Account), or use issuer param
      if (name.includes(':')) {
        const parts = name.split(':')
        params.set('issuer', parts[0].trim())
      } else {
        params.set('issuer', name)
      }

      if (algo !== 'SHA1') {
        params.set('algorithm', algo)
      }
      if (digits !== 6) {
        params.set('digits', digits.toString())
      }
      if (period !== 30) {
        params.set('period', period.toString())
      }

      return `otpauth://totp/${label}?${params.toString()}`
    },

    /**
     * Export tokens as JSON string (all or specific array of tokens)
     */
    exportTokens(tokenList = null) {
      const list = tokenList || this.tokens
      const exportData = {
        version: 1,
        exportedAt: new Date().toISOString(),
        tokens: list.map(t => ({
          name: t.name,
          secret: t.secret,
          algorithm: t.algorithm,
          digits: t.digits,
          period: t.period,
          group: t.group || ''
        }))
      }
      return JSON.stringify(exportData, null, 2)
    },

    /**
     * Download tokens as a JSON file
     */
    downloadExport(tokenList = null, filename = null) {
      const json = this.exportTokens(tokenList)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      
      const defaultName = filename || `totp-backup-${new Date().toISOString().split('T')[0]}.json`
      const a = document.createElement('a')
      a.href = url
      a.download = defaultName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    },

    /**
     * Import tokens from JSON string
     * @param {boolean} replace - When true, replace all existing tokens
     * @returns {number} Number of tokens imported (deduplicated)
     */
    importTokens(jsonString, replace = false) {
      try {
        const data = JSON.parse(jsonString)

        let tokenList = null
        if (Array.isArray(data)) {
          tokenList = data
        } else if (data && Array.isArray(data.tokens)) {
          tokenList = data.tokens
        } else {
          throw new Error('Invalid import format: missing tokens array')
        }

        // Build a dedupe key set from the tokens we already have
        const existing = new Set(
          (replace ? [] : this.tokens).map(t => `${normalizeSecret(t.secret)}|${t.name}`)
        )

        if (replace) {
          this.tokens = []
        }

        let imported = 0
        for (const token of tokenList) {
          if (!token.secret) continue
          const secret = normalizeSecret(token.secret)
          const name = token.name || 'Imported'
          const key = `${secret}|${name}`
          if (existing.has(key)) continue
          existing.add(key)
          this.addToken({
            name,
            secret,
            algorithm: token.algorithm || 'SHA-1',
            digits: token.digits || 6,
            period: token.period || 30,
            group: token.group || ''
          })
          imported++
        }

        return imported
      } catch (e) {
        console.error('Failed to import tokens:', e)
        throw e
      }
    },

  }
})

