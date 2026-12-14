<script setup>
import { ref, computed } from 'vue'
import Button from 'primevue/button'
import ImportUpload from './ImportUpload.vue'
import AboutDrawer from './AboutDrawer.vue'
import WebdavModal from './WebdavModal.vue'
import { useThemeStore } from '@/stores/themeStore.js'
import { useI18n } from '@/stores/localeStore.js'

const emit = defineEmits(['clear-all', 'export', 'cycle-theme'])

const showAboutDrawer = ref(false)
const showWebdavModal = ref(false)

const themeStore = useThemeStore()
const { t, locale, toggle } = useI18n()

const themeIcon = computed(() => {
  return { dark: 'pi pi-moon', light: 'pi pi-sun', system: 'pi pi-desktop' }[themeStore.mode]
})

const themeLabel = computed(() => {
  return { dark: t('深色'), light: t('浅色'), system: t('跟随系统') }[themeStore.mode]
})

const localeLabel = computed(() => locale.value === 'zh' ? 'EN' : '中')
</script>

<template>
  <nav class="top-nav">
    <div class="nav-content">
      <div class="nav-brand">
        <div class="brand-badge">
          <i class="pi pi-shield"></i>
        </div>
        <div class="brand-text">
          <span class="brand-name">2FA SENTINEL</span>
          <span class="brand-tag">LOCAL // E2EE</span>
        </div>
      </div>

      <div class="nav-actions desktop-only">
        <Button
          :label="t('WebDAV 云同步')"
          icon="pi pi-cloud"
          class="cyber-btn cyber-btn-primary"
          size="small"
          @click="showWebdavModal = true"
        />
        <Button
          :label="t('批量导出')"
          icon="pi pi-download"
          class="cyber-btn"
          size="small"
          @click="emit('export')"
        />
        <ImportUpload />
        <Button
          :label="t('清空')"
          icon="pi pi-trash"
          class="cyber-btn cyber-btn-danger"
          size="small"
          @click="(e) => emit('clear-all', e)"
        />
      </div>

      <!-- Language toggle -->
      <Button
        :label="localeLabel"
        text
        size="small"
        class="locale-btn"
        :title="t('切换语言')"
        :aria-label="t('切换语言')"
        @click="toggle()"
      />

      <!-- Theme toggle (always visible, incl. mobile) -->
      <Button
        :icon="themeIcon"
        text
        size="small"
        class="theme-btn"
        :title="t('主题：{label}（点击切换）', { label: themeLabel })"
        :aria-label="t('切换主题')"
        @click="emit('cycle-theme')"
      />

      <!-- About button -->
      <Button
        icon="pi pi-info-circle"
        :label="t('关于')"
        text
        size="small"
        class="about-btn"
        @click="showAboutDrawer = true"
      />
    </div>
  </nav>

  <!-- About Drawer -->
  <AboutDrawer v-model:visible="showAboutDrawer" />

  <!-- WebDAV Modal -->
  <WebdavModal v-model:visible="showWebdavModal" />
</template>

<style scoped>
.top-nav {
  background: var(--bg-code);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid rgba(59, 130, 246, 0.15);
  position: sticky;
  top: 0;
  z-index: 1000;
  box-shadow: 0 4px 20px var(--shadow);
}

.nav-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 1.75rem;
  height: 64px;
  gap: 1rem;
}

.nav-brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.brand-badge {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.2) 0%, rgba(59, 130, 246, 0.2) 100%);
  border: 1px solid rgba(56, 189, 248, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #38bdf8;
  font-size: 1rem;
  box-shadow: 0 0 12px rgba(56, 189, 248, 0.25);
}

.brand-text {
  display: flex;
  flex-direction: column;
}

.brand-name {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.95rem;
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: 0.08em;
  background: linear-gradient(90deg, var(--text-primary), #38bdf8);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.brand-tag {
  font-size: 0.55rem;
  font-family: 'JetBrains Mono', monospace;
  color: #38bdf8;
  letter-spacing: 0.12em;
  font-weight: 700;
}

.nav-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.cyber-btn {
  background: var(--bg-hover) !important;
  border: 1px solid var(--border) !important;
  color: var(--text-secondary) !important;
  font-size: 0.8125rem !important;
  font-weight: 500 !important;
  border-radius: 8px !important;
  padding: 0.45rem 0.85rem !important;
  transition: all 0.2s ease !important;
}

.cyber-btn:hover {
  background: var(--bg-hover) !important;
  border-color: var(--border-strong) !important;
  color: #ffffff !important;
}

.cyber-btn-primary {
  background: rgba(14, 165, 233, 0.15) !important;
  border-color: rgba(56, 189, 248, 0.35) !important;
  color: #38bdf8 !important;
}

.cyber-btn-primary:hover {
  background: rgba(14, 165, 233, 0.25) !important;
  border-color: rgba(56, 189, 248, 0.6) !important;
  box-shadow: 0 0 12px rgba(56, 189, 248, 0.3) !important;
}

.cyber-btn-danger:hover {
  background: rgba(239, 68, 68, 0.15) !important;
  border-color: rgba(239, 68, 68, 0.4) !important;
  color: #f87171 !important;
}

.about-btn {
  color: var(--text-muted) !important;
}

.about-btn:hover {
  background: var(--bg-hover) !important;
  color: #ffffff !important;
}

.theme-btn {
  color: var(--text-muted) !important;
}

.theme-btn:hover {
  background: var(--bg-hover) !important;
  color: #38bdf8 !important;
}

.locale-btn {
  color: var(--text-muted) !important;
  font-weight: 700;
  min-width: 40px;
}

.locale-btn:hover {
  background: var(--bg-hover) !important;
  color: #38bdf8 !important;
}

@media (max-width: 1024px) {
  .desktop-only {
    display: none;
  }
}
</style>