<script setup lang="ts">
/**
 * SlotList —— 左侧 12 槽位：选中、内联改名、清空（置空）。
 */
import { computed, ref } from 'vue'
import { store } from '../../composables/store'
import { MAX_NAME_LEN, totalSeconds } from '../../domain/waveform'

const editingIdx = ref<number | null>(null)
const editText = ref('')
const editError = ref('')

const list = computed(() =>
  Array.from({ length: 12 }, (_, i) => {
    const slot = store.slots.value[i]
    return {
      index: i,
      name: slot?.name ?? '',
      rows: slot?.rows.length ?? 0,
    }
  }),
)

function summary(idx: number): string {
  const s = store.slots.value[idx]
  if (!s || s.rows.length === 0) return '空槽'
  return `${s.rows.length} 页 · ${totalSeconds(s)} 秒`
}

function startEdit(i: number): void {
  editingIdx.value = i
  editText.value = store.slots.value[i]?.name ?? ''
  editError.value = ''
}
function commitEdit(i: number): void {
  const r = store.renameSlot(i, editText.value)
  if (!r.ok) {
    editError.value = r.message ?? ''
    return
  }
  editingIdx.value = null
  editError.value = ''
}
function cancelEdit(): void {
  editingIdx.value = null
  editError.value = ''
}

function doClear(i: number): void {
  const s = store.slots.value[i]
  const hasData = !!s && (s.name !== '' || s.rows.length > 0)
  if (hasData && !window.confirm(`确定清空槽位 ${i + 1}「${s.name || '未命名'}」吗？`)) return
  store.clearSlot(i)
}
</script>

<template>
  <div class="slot-list">
    <h3 class="panel-title"><span>SLOT MATRIX</span><b>12 UNIT</b></h3>
    <div
      v-for="item in list"
      :key="item.index"
      class="slot-card"
      :class="{ active: store.selectedIndex.value === item.index }"
      role="button"
      tabindex="0"
      @click="store.select(item.index)"
      @keyup.enter="store.select(item.index)"
    >
      <span class="slot-idx">{{ String(item.index + 1).padStart(2, '0') }}</span>
      <div class="slot-main">
        <template v-if="editingIdx === item.index">
          <input
            v-model="editText"
            class="name-input"
            :maxlength="MAX_NAME_LEN"
            @click.stop
            @keyup.enter="commitEdit(item.index)"
            @keyup.esc="cancelEdit"
            @blur="commitEdit(item.index)"
            autofocus
          />
          <span v-if="editError" class="edit-err">{{ editError }}</span>
        </template>
        <template v-else>
          <span class="slot-name" :class="{ empty: !item.name }">
            {{ item.name || '（空）' }}
          </span>
        </template>
        <span class="slot-summary">{{ summary(item.index) }}</span>
      </div>
      <div class="slot-ops" @click.stop>
        <button type="button" title="改名" @click="startEdit(item.index)">改名</button>
        <button
          type="button"
          title="清空"
          :disabled="!item.name && item.rows === 0"
          @click="doClear(item.index)"
        >
          清空
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.panel-title {
  margin: 0 0 10px;
  padding: 0 2px 9px;
  border-bottom: 1px solid var(--color-border);
  font: 600 10px/1 ui-monospace, monospace;
  letter-spacing: 1.4px;
  color: var(--color-cyan);
  display: flex;
  justify-content: space-between;
}
.panel-title b { color: var(--color-muted); font-weight: 500; }
.panel-title span::before { content: '▰'; color: var(--color-accent); margin-right: 7px; }
.slot-list { display: flex; flex-direction: column; gap: 5px; }
.slot-card {
  display: flex; align-items: center; gap: 8px; padding: 8px;
  border: 1px solid transparent;
  border-bottom-color: var(--color-border);
  background: rgba(8, 18, 23, .22);
  cursor: pointer;
  position: relative;
  transition: border-color .16s ease, background .16s ease, transform .16s ease;
}
.slot-card:hover {
  border-color: var(--color-border-strong);
  background: rgba(114, 211, 212, .06);
  transform: translateX(2px);
}
.slot-card.active {
  background: linear-gradient(90deg, var(--color-accent-weak), rgba(240,160,75,.025));
  border-color: rgba(240,160,75,.45);
  border-left: 2px solid var(--color-accent);
}
.slot-card.active::after {
  content: '';
  position: absolute;
  right: -1px;
  top: 0;
  width: 9px;
  height: 9px;
  border-top: 1px solid var(--color-accent);
  border-right: 1px solid var(--color-accent);
}
.slot-idx {
  flex: none; width: 24px; color: #5e747e; font: 600 11px/1 ui-monospace, monospace; letter-spacing: -.04em;
}
.slot-card.active .slot-idx {
  color: var(--color-accent-strong);
}
.slot-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.slot-name {
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.slot-name.empty {
  color: var(--color-muted);
  font-style: italic;
}
.slot-summary {
  font: 10px/1.3 ui-monospace, monospace;
  color: var(--color-muted);
}
.name-input {
  width: 100%;
  color: var(--color-text);
  background: var(--color-panel-deep);
  border: 1px solid var(--color-accent);
  border-radius: 2px;
  padding: 2px 4px;
  font-size: 13px;
}
.edit-err {
  color: var(--color-danger);
  font-size: 11px;
}
.slot-ops {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: none;
}
.slot-ops button {
  border: 1px solid var(--color-border);
  background: #13232b;
  border-radius: 2px;
  font-size: 10px;
  padding: 1px 6px;
  color: #80959e;
  transition: .16s ease;
}
.slot-ops button:hover:not(:disabled) {
  color: var(--color-cyan);
  border-color: var(--color-cyan);
}
.slot-ops button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
