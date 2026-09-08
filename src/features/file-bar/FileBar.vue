<script setup lang="ts">
/**
 * FileBar —— 顶部：导入(文件/拖拽/粘贴)、新建(通道×模板)、导出 JSON、文件状态。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { store } from '../../composables/store'
import { CHANNEL_LABELS, SLOT_COUNT } from '../../domain/waveform'
import type { ChannelType } from '../../domain/waveform'
import { detectPresetPack } from '../../domain/parser'
import { TEMPLATE_CATALOG, slotsFromTemplate } from '../../domain/preset'
import type { TemplateInfo } from '../../domain/preset'
import { hasExportErrors } from '../../domain/validator'

const dragging = ref(false)
const showNew = ref(false)
const showPaste = ref(false)
const pasteText = ref('')
const note = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
/** 检测到「预设包」（双通道分组）待选择通道 */
const presetPick = ref<{ text: string; name: string; channels: ChannelType[] } | null>(null)

function openFileDialog(): void {
  fileInput.value?.click()
}

const errCount = computed(() => store.exportIssues.value.filter((i) => i.level === 'error').length)
const fileLabel = computed(() => {
  if (!store.loaded.value) return '（未导入）'
  const ch = CHANNEL_LABELS[store.channelType.value]
  return `${store.fileName.value} · ${ch}`
})

function flash(t: string): void {
  note.value = t
  window.setTimeout(() => {
    if (note.value === t) note.value = ''
  }, 2600)
}

function confirmDiscard(): boolean {
  if (store.dirty.value && !store.loaded.value) return true
  if (store.dirty.value) {
    return window.confirm('当前有未导出的修改，确定放弃并继续吗？')
  }
  return true
}

async function handleFile(file: File): Promise<void> {
  if (!file) return
  if (!/\.(json|txt)$/i.test(file.name) && file.type !== 'application/json') {
    window.alert('请选择 .json 波形文件')
    return
  }
  if (!confirmDiscard()) return
  const text = await file.text()
  tryImportText(text, file.name)
}

/** 统一导入入口：普通通道文件直接导入；检测到预设包则弹出通道选择。 */
function tryImportText(text: string, name: string): boolean {
  const r = store.importText(text, name)
  if (r.ok) {
    flash(`已导入 ${name || 'JSON'}`)
    return true
  }
  const channels = detectPresetPack(text)
  if (channels.length > 0) {
    presetPick.value = { text, name, channels }
    return false
  }
  window.alert(r.message ?? '导入失败')
  return false
}

/** 预设包：选定通道后按该通道 12 波形装载 */
function pickPresetChannel(channel: ChannelType): void {
  const p = presetPick.value
  if (!p) return
  const r = store.importPresetChannel(p.text, channel, p.name)
  presetPick.value = null
  if (r.ok) {
    flash(`已导入 ${CHANNEL_LABELS[channel]} 预设（${p.name || CHANNEL_LABELS[channel]}）`)
  } else {
    window.alert(r.message ?? '导入失败')
  }
}

function onPickFile(e: Event): void {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (f) void handleFile(f)
  input.value = ''
}

// —— 全局拖拽导入 ——
function onDragOver(e: DragEvent): void {
  e.preventDefault()
  dragging.value = true
}
function onDragLeave(e: DragEvent): void {
  if (!e.relatedTarget) dragging.value = false
}
function onDrop(e: DragEvent): void {
  e.preventDefault()
  dragging.value = false
  const f = e.dataTransfer?.files?.[0]
  if (f) void handleFile(f)
}
onMounted(() => {
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('drop', onDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragover', onDragOver)
  window.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('drop', onDrop)
})

// —— 新建 ——
function pickTemplate(info: TemplateInfo): void {
  if (!confirmDiscard()) return
  store.startFromSlots(info.channel, slotsFromTemplate(info))
  showNew.value = false
  flash(`已新建：${info.label}`)
}

// —— 粘贴 ——
function doPaste(): void {
  const text = pasteText.value.trim()
  if (!text) return
  if (!confirmDiscard()) return
  if (tryImportText(text, '')) {
    showPaste.value = false
    pasteText.value = ''
  }
}

// —— 导出 ——
function doExport(): void {
  if (!store.loaded.value) {
    window.alert('请先导入或新建波形文件')
    return
  }
  if (hasExportErrors(store.exportIssues.value)) {
    const first = store.exportIssues.value.find((i) => i.level === 'error')
    window.alert(`存在 ${errCount.value} 处错误，已阻止导出：\n${first?.message ?? ''}`)
    return
  }
  const text = store.exportText.value
  const base = store.fileName.value.replace(/\.(json|txt)$/i, '') || store.defaultFileName(store.channelType.value)
  const filename = /\.json$/i.test(base) ? base : `${base}.json`
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  flash(`已导出 ${filename}`)
}

const catalog = TEMPLATE_CATALOG
</script>

<template>
  <div class="filebar">
    <span class="brand">OMAO 波形可视化编辑器</span>

    <div class="group">
      <button type="button" @click="openFileDialog">导入 JSON</button>
      <button type="button" @click="showPaste = true">粘贴</button>
      <button type="button" class="primary" @click="showNew = true">新建</button>
      <button type="button" @click="doExport">导出 JSON</button>
      <input
        ref="fileInput"
        type="file"
        accept=".json,.txt,application/json"
        hidden
        @change="onPickFile"
      />
    </div>

    <div class="status">
      <span class="file">{{ fileLabel }}</span>
      <span v-if="store.dirty.value" class="dot dirty">● 未保存</span>
      <span v-if="store.loaded.value && !store.dirty.value" class="dot saved">● 与导入一致</span>
      <span v-if="errCount" class="dot err">● {{ errCount }} 错误（阻止导出）</span>
    </div>

    <span v-if="note" class="note">{{ note }}</span>

    <!-- 拖拽遮罩 -->
    <div v-if="dragging" class="drop-overlay">松开以导入 JSON</div>

    <!-- 新建弹窗 -->
    <div v-if="showNew" class="modal-mask" @click.self="showNew = false">
      <div class="modal">
        <h3>新建波形文件</h3>
        <div class="template-grid">
          <div v-for="t in catalog" :key="t.channel + t.kind" class="template-card" @click="pickTemplate(t)">
            <div class="t-label">{{ t.label }}</div>
            <div class="t-desc">{{ t.desc }}</div>
            <div v-if="t.sourceNote" class="t-note">{{ t.sourceNote }}</div>
          </div>
        </div>
        <p class="m-hint">共 {{ SLOT_COUNT }} 个槽位；导出时 optionalWaveformsData 固定 12 项。</p>
        <button type="button" @click="showNew = false">取消</button>
      </div>
    </div>

    <!-- 粘贴弹窗 -->
    <div v-if="showPaste" class="modal-mask" @click.self="showPaste = false">
      <div class="modal">
        <h3>粘贴 JSON</h3>
        <textarea v-model="pasteText" rows="10" placeholder="在此粘贴波形 JSON 内容…" spellcheck="false" />
        <div class="modal-actions">
          <button type="button" @click="showPaste = false">取消</button>
          <button type="button" class="primary" @click="doPaste">导入</button>
        </div>
      </div>
    </div>

    <!-- 预设包：选择通道弹窗 -->
    <div v-if="presetPick" class="modal-mask" @click.self="presetPick = null">
      <div class="modal">
        <h3>选择要打开的通道</h3>
        <p class="m-hint">
          检测到「预设包」（双通道分组）{{ presetPick.name ? `：${presetPick.name}` : '' }}，选择要打开的电机通道：
        </p>
        <div class="template-grid">
          <div
            v-for="c in presetPick.channels"
            :key="c"
            class="template-card"
            @click="pickPresetChannel(c)"
          >
            <div class="t-label">{{ CHANNEL_LABELS[c] }}</div>
            <div class="t-desc">{{ c === 'swing' ? '入体摇摆 · 低频位移（12 波形）' : '体外震动 · 中高频脉冲（12 波形）' }}</div>
          </div>
        </div>
        <button type="button" @click="presetPick = null">取消</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.filebar {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 10px 16px;
  background: var(--color-panel);
  border-bottom: 1px solid var(--color-border);
}
.brand {
  font-weight: 700;
}
.group {
  display: flex;
  gap: 6px;
}
button {
  border: 1px solid var(--color-border);
  background: #fff;
  padding: 4px 12px;
  border-radius: 5px;
  font-size: 13px;
}
button.primary {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: #fff;
}
.status {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  font-size: 12px;
  color: var(--color-muted);
}
.file {
  color: var(--color-text);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dot.dirty {
  color: #b45309;
}
.dot.saved {
  color: var(--color-ok);
}
.dot.err {
  color: var(--color-danger);
}
.note {
  color: var(--color-ok);
  font-size: 12px;
}
.drop-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(59, 130, 246, 0.12);
  border: 3px dashed var(--color-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  color: var(--color-accent);
  font-weight: 600;
  pointer-events: none;
}
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 40;
}
.modal {
  background: #fff;
  border-radius: 10px;
  padding: 18px;
  width: 560px;
  max-width: 92vw;
  max-height: 84vh;
  overflow: auto;
}
.modal h3 {
  margin: 0 0 12px;
}
.template-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.template-card {
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  padding: 10px;
  cursor: pointer;
}
.template-card:hover {
  border-color: var(--color-accent);
  background: var(--color-accent-weak);
}
.t-label {
  font-weight: 600;
  margin-bottom: 4px;
}
.t-desc {
  font-size: 12px;
  color: #374151;
}
.t-note {
  font-size: 11px;
  color: var(--color-muted);
  margin-top: 6px;
}
.m-hint {
  color: var(--color-muted);
  font-size: 12px;
}
textarea {
  width: 100%;
  font-family: monospace;
  font-size: 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  padding: 8px;
  resize: vertical;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}
</style>
