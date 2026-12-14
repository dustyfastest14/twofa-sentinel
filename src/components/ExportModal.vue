<script setup>
import { ref, computed, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import { useTokenStore } from '@/stores/tokenStore.js'
import { useI18n } from '@/stores/localeStore.js'
import QRCode from 'qrcode'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  // If singleToken is passed, modal enters Single Export mode; otherwise Batch Export mode.
  singleToken: {
    type: Object,
    default: null
  }
})

const emit = defineEmits(['update:visible'])

const store = useTokenStore()
const toast = useToast()
const { t } = useI18n()

const selectedIds = ref([])
const singleQrDataUrl = ref('')
const isGeneratingQr = ref(false)

const isSingleMode = computed(() => !!props.singleToken)

// Computed single URI
const singleUri = computed(() => {
  if (!props.singleToken) return ''
  return store.getOtpauthUri(props.singleToken)
})

// Initialize/Reset selected tokens whenever batch modal opens
watch(
  () => props.visible,
  async (val) => {
    if (val) {
      if (props.singleToken) {
        // Generate QR code for single token
        generateSingleQr()
      } else {
        // Batch mode: select all tokens by default
        selectedIds.value = store.tokens.map((t) => t.id)
      }
    } else {
      singleQrDataUrl.value = ''
    }
  }
)

watch(
  () => props.singleToken,
  () => {
    if (props.visible && props.singleToken) {
      generateSingleQr()
    }
  }
)

async function generateSingleQr() {
  if (!props.singleToken) return
  isGeneratingQr.value = true
  try {
    const uri = store.getOtpauthUri(props.singleToken)
    singleQrDataUrl.value = await QRCode.toDataURL(uri, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#f8fafc'
      }
    })
  } catch (err) {
    console.error('Failed to generate QR code:', err)
  } finally {
    isGeneratingQr.value = false
  }
}

// Batch mode computed
const isAllSelected = computed(() => {
  return (
    store.tokens.length > 0 && selectedIds.value.length === store.tokens.length
  )
})

function toggleSelectAll() {
  if (isAllSelected.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = store.tokens.map((t) => t.id)
  }
}

function toggleItem(id) {
  const index = selectedIds.value.indexOf(id)
  if (index > -1) {
    selectedIds.value.splice(index, 1)
  } else {
    selectedIds.value.push(id)
  }
}

// Copy single URI
function copySingleUri() {
  if (!singleUri.value) return
  navigator.clipboard.writeText(singleUri.value)
  toast.add({
    severity: 'success',
    summary: t('已复制链接'),
    detail: t('otpauth:// 协议 URI 已复制到剪贴板'),
    life: 2500
  })
}

// Download single JSON
function downloadSingleJson() {
  if (!props.singleToken) return
  const safeName = (props.singleToken.name || 'token')
    .replace(/[\\/:*?"<>|]/g, '_')
    .slice(0, 30)
  store.downloadExport(
    [props.singleToken],
    `totp-${safeName}-${new Date().toISOString().split('T')[0]}.json`
  )
  toast.add({
    severity: 'success',
    summary: t('导出成功'),
    detail: t('已导出令牌「{name}」', { name: props.singleToken.name }),
    life: 2500
  })
}

// Download batch JSON
function downloadBatchJson() {
  if (selectedIds.value.length === 0) {
    toast.add({
      severity: 'warn',
      summary: t('提示'),
      detail: t('请至少选择一个要导出的令牌'),
      life: 2500
    })
    return
  }

  const selectedTokens = store.tokens.filter((t) =>
    selectedIds.value.includes(t.id)
  )
  store.downloadExport(
    selectedTokens,
    `totp-batch-${selectedTokens.length}-${new Date().toISOString().split('T')[0]}.json`
  )
  toast.add({
    severity: 'success',
    summary: t('批量导出成功'),
    detail: t('已导出 {count} 个令牌备份', { count: selectedTokens.length }),
    life: 3000
  })
  emit('update:visible', false)
}

// Copy batch URIs
function copyBatchUris() {
  if (selectedIds.value.length === 0) {
    toast.add({
      severity: 'warn',
      summary: t('提示'),
      detail: t('请至少选择一个令牌'),
      life: 2500
    })
    return
  }

  const selectedTokens = store.tokens.filter((t) =>
    selectedIds.value.includes(t.id)
  )
  const uris = selectedTokens.map((t) => store.getOtpauthUri(t)).join('\n')
  navigator.clipboard.writeText(uris)
  toast.add({
    severity: 'success',
    summary: t('复制成功'),
    detail: t('已复制 {count} 条 otpauth:// 协议链接至剪贴板', { count: selectedTokens.length }),
    life: 3000
  })
}
</script>

<template>
  <Dialog
    :visible="visible"
    @update:visible="emit('update:visible', $event)"
    modal
    :dismissableMask="true"
    :header="false"
    class="cyber-export-modal"
  >
    <div class="modal-box">
      <!-- Modal Header -->
      <div class="modal-header">
        <div class="modal-title-group">
          <div class="title-icon">
            <i :class="isSingleMode ? 'pi pi-share-alt' : 'pi pi-download'"></i>
          </div>
          <div class="title-text">
            <h3>{{ isSingleMode ? t('导出单条令牌') : t('批量导出令牌') }}</h3>
            <span class="subtitle">
              {{
                isSingleMode
                  ? t('支持二维码扫码迁移、协议链接与 JSON 备份')
                  : t('自由选择令牌批量导出为 JSON 或纯文本协议列表')
              }}
            </span>
          </div>
        </div>
        <button
          class="close-btn"
          @click="emit('update:visible', false)"
          :title="t('关闭')"
        >
          <i class="pi pi-times"></i>
        </button>
      </div>

      <!-- ================= SINGLE EXPORT MODE ================= -->
      <div v-if="isSingleMode" class="single-export-body">
        <div class="single-token-badge">
          <span class="token-name-label">{{ singleToken.name }}</span>
          <span class="badge algo-badge">{{ singleToken.algorithm || 'SHA-1' }}</span>
          <span class="badge period-badge">{{ singleToken.period || 30 }}s</span>
        </div>

        <!-- QR Code Area -->
        <div class="qr-preview-box">
          <div v-if="singleQrDataUrl" class="qr-wrapper">
            <img :src="singleQrDataUrl" :alt="t('2FA 二维码')" class="qr-img" />
            <div class="qr-glow"></div>
          </div>
          <div v-else class="qr-loading">
            <i class="pi pi-spin pi-spinner"></i>
            <span>{{ t('正在生成高精度二维码...') }}</span>
          </div>
          <p class="qr-hint">
            <i class="pi pi-camera"></i>
            {{ t('使用手机身份验证器直接扫码录入') }}
          </p>
        </div>

        <!-- URI string preview -->
        <div class="uri-box">
          <span class="uri-label">{{ t('OTPAUTH 协议 URI：') }}</span>
          <div class="uri-text-wrapper" @click="copySingleUri">
            <span class="uri-text">{{ singleUri }}</span>
            <button class="uri-copy-btn" :title="t('复制链接')">
              <i class="pi pi-copy"></i>
            </button>
          </div>
        </div>

        <!-- Single Actions -->
        <div class="modal-actions">
          <Button
            :label="t('复制协议链接')"
            icon="pi pi-clone"
            class="cyber-action-btn secondary-action"
            @click="copySingleUri"
          />
          <Button
            :label="t('下载单条 JSON')"
            icon="pi pi-download"
            class="cyber-action-btn primary-action"
            @click="downloadSingleJson"
          />
        </div>
      </div>

      <!-- ================= BATCH EXPORT MODE ================= -->
      <div v-else class="batch-export-body">
        <div class="batch-toolbar">
          <div class="batch-select-stats" @click="toggleSelectAll">
            <div class="cyber-checkbox" :class="{ checked: isAllSelected }">
              <i v-if="isAllSelected" class="pi pi-check"></i>
            </div>
            <span>{{ t('全选所有 (已选 {n}/{total})', { n: selectedIds.length, total: store.tokens.length }) }}</span>
          </div>
          <span class="batch-hint">{{ t('点击项目进行单选或取消') }}</span>
        </div>

        <!-- Tokens Checkbox List -->
        <div class="token-selection-list">
          <div
            v-for="tk in store.tokens"
            :key="tk.id"
            class="token-select-item"
            :class="{ active: selectedIds.includes(tk.id) }"
            @click="toggleItem(tk.id)"
          >
            <div
              class="cyber-checkbox"
              :class="{ checked: selectedIds.includes(tk.id) }"
            >
              <i v-if="selectedIds.includes(tk.id)" class="pi pi-check"></i>
            </div>
            <div class="item-info">
              <span class="item-name">{{ tk.name }}</span>
              <span class="item-meta">{{ tk.algorithm || 'SHA-1' }} · {{ tk.period || 30 }}s</span>
            </div>
          </div>
        </div>

        <!-- Batch Actions -->
        <div class="modal-actions">
          <Button
            :label="t('复制所选协议链接')"
            icon="pi pi-clone"
            class="cyber-action-btn secondary-action"
            :disabled="selectedIds.length === 0"
            @click="copyBatchUris"
          />
          <Button
            :label="t('导出所选 JSON ({count})', { count: selectedIds.length })"
            icon="pi pi-download"
            class="cyber-action-btn primary-action"
            :disabled="selectedIds.length === 0"
            @click="downloadBatchJson"
          />
        </div>
      </div>
    </div>
  </Dialog>
</template>

<style>
/* Global Dialog overrides for cyber-export-modal */
.cyber-export-modal.p-dialog {
  background: var(--bg-modal) !important;
  border: 1px solid rgba(59, 130, 246, 0.3) !important;
  backdrop-filter: blur(24px) !important;
  -webkit-backdrop-filter: blur(24px) !important;
  border-radius: 20px !important;
  color: var(--text-primary) !important;
  box-shadow: 0 20px 60px var(--shadow), 0 0 40px rgba(56, 189, 248, 0.15) !important;
  width: 90vw;
  max-width: 520px;
  overflow: hidden;
}

.cyber-export-modal .p-dialog-content {
  padding: 0 !important;
  background: transparent !important;
}
</style>

<style scoped>
.modal-box {
  display: flex;
  flex-direction: column;
}

/* Header */
.modal-header {
  padding: 1.25rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(59, 130, 246, 0.15);
  background: var(--bg-code);
}

.modal-title-group {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.title-icon {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.25) 0%, rgba(59, 130, 246, 0.25) 100%);
  border: 1px solid rgba(56, 189, 248, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #38bdf8;
  font-size: 1.15rem;
  box-shadow: 0 0 15px rgba(56, 189, 248, 0.2);
}

.title-text h3 {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: -0.01em;
}

.title-text .subtitle {
  font-size: 0.75rem;
  color: var(--text-muted);
  display: block;
  margin-top: 2px;
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--bg-hover);
  border: 1px solid var(--border);
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
}

.close-btn:hover {
  background: rgba(239, 68, 68, 0.2);
  border-color: rgba(239, 68, 68, 0.4);
  color: #f87171;
}

/* Single Mode Body */
.single-export-body {
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.25rem;
}

.single-token-badge {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background: var(--bg-surface-2);
  padding: 0.4rem 0.85rem;
  border-radius: 100px;
  border: 1px solid rgba(56, 189, 248, 0.25);
}

.token-name-label {
  font-weight: 700;
  color: var(--text-primary);
  font-size: 0.9rem;
}

.badge {
  font-size: 0.65rem;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 6px;
  text-transform: uppercase;
}

.algo-badge {
  background: rgba(56, 189, 248, 0.15);
  color: #38bdf8;
  border: 1px solid rgba(56, 189, 248, 0.3);
}

.period-badge {
  background: rgba(16, 185, 129, 0.15);
  color: #34d399;
  border: 1px solid rgba(16, 185, 129, 0.3);
}

.qr-preview-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.qr-wrapper {
  position: relative;
  background: var(--bg-surface);
  padding: 12px;
  border-radius: 16px;
  box-shadow: 0 0 35px rgba(56, 189, 248, 0.25);
  display: flex;
  align-items: center;
  justify-content: center;
}

.qr-img {
  width: 190px;
  height: 190px;
  display: block;
}

.qr-loading {
  width: 214px;
  height: 214px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  color: var(--text-muted);
  font-size: 0.85rem;
  background: var(--bg-surface-2);
  border-radius: 16px;
  border: 1px dashed rgba(56, 189, 248, 0.3);
}

.qr-loading i {
  font-size: 1.75rem;
  color: #38bdf8;
}

.qr-hint {
  margin: 0;
  font-size: 0.8rem;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.uri-box {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.uri-label {
  font-size: 0.75rem;
  color: var(--text-faint);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.uri-text-wrapper {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--bg-code);
  border: 1px solid rgba(59, 130, 246, 0.2);
  border-radius: 10px;
  padding: 0.5rem 0.75rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.uri-text-wrapper:hover {
  border-color: #38bdf8;
  background: var(--bg-surface-2);
}

.uri-text {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding-right: 0.5rem;
}

.uri-copy-btn {
  background: transparent;
  border: none;
  color: #38bdf8;
  cursor: pointer;
  font-size: 0.9rem;
  display: flex;
  align-items: center;
}

/* Batch Mode Body */
.batch-export-body {
  padding: 1.25rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.batch-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border);
}

.batch-select-stats {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  cursor: pointer;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-secondary);
  user-select: none;
}

.batch-hint {
  font-size: 0.75rem;
  color: var(--text-faint);
}

.token-selection-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 280px;
  overflow-y: auto;
  padding-right: 4px;
}

.token-selection-list::-webkit-scrollbar {
  width: 5px;
}
.token-selection-list::-webkit-scrollbar-thumb {
  background: rgba(56, 189, 248, 0.25);
  border-radius: 4px;
}

.token-select-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.65rem 0.85rem;
  background: var(--bg-surface-2);
  border: 1px solid var(--border);
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s ease;
  user-select: none;
}

.token-select-item:hover {
  background: var(--bg-surface-2);
  border-color: rgba(56, 189, 248, 0.3);
}

.token-select-item.active {
  background: rgba(14, 165, 233, 0.1);
  border-color: rgba(56, 189, 248, 0.4);
}

.item-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.item-name {
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--text-primary);
}

.item-meta {
  font-size: 0.72rem;
  color: var(--text-faint);
  font-family: 'JetBrains Mono', monospace;
}

/* Custom Cyber Checkbox */
.cyber-checkbox {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1px solid var(--border-strong);
  background: rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.2s ease;
}

.cyber-checkbox.checked {
  background: #0284c7;
  border-color: #38bdf8;
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.4);
}

.cyber-checkbox i {
  font-size: 0.65rem;
  color: #ffffff;
  font-weight: 800;
}

/* Modal Actions */
.modal-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  margin-top: 0.5rem;
}

.cyber-action-btn {
  flex: 1;
  font-size: 0.85rem !important;
  font-weight: 600 !important;
  border-radius: 10px !important;
  padding: 0.65rem 1rem !important;
  transition: all 0.2s ease !important;
}

.primary-action {
  background: linear-gradient(135deg, #0284c7 0%, #2563eb 100%) !important;
  border: 1px solid #38bdf8 !important;
  color: #ffffff !important;
  box-shadow: 0 4px 15px rgba(2, 132, 199, 0.3) !important;
}

.primary-action:hover:not(:disabled) {
  box-shadow: 0 6px 20px rgba(56, 189, 248, 0.45) !important;
  transform: translateY(-1px);
}

.secondary-action {
  background: var(--bg-surface-2) !important;
  border: 1px solid var(--border-strong) !important;
  color: var(--text-secondary) !important;
}

.secondary-action:hover:not(:disabled) {
  background: var(--bg-surface-2) !important;
  color: #ffffff !important;
  border-color: rgba(56, 189, 248, 0.3) !important;
}
</style>
