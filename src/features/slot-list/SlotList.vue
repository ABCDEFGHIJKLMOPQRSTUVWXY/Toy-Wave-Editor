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
    <h3 class="panel-title">波形槽位（12）</h3>
    <div
      v-for="item in list"
      :key="item.index"
      class="slot-card"
      :class="{ active: store.selectedIndex.value === item.index }"
      @click="store.select(item.index)"
    >
      <span class="slot-idx">{{ item.index + 1 }}</span>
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
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--color-muted);
  font-weight: 600;
}
.slot-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.slot-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  cursor: pointer;
}
.slot-card:hover {
  border-color: var(--color-accent);
}
.slot-card.active {
  background: var(--color-accent-weak);
  border-color: var(--color-accent);
}
.slot-idx {
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #e5e7eb;
  color: #374151;
  font-size: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
}
.slot-card.active .slot-idx {
  background: var(--color-accent);
  color: #fff;
}
.slot-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.slot-name {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.slot-name.empty {
  color: var(--color-muted);
  font-style: italic;
}
.slot-summary {
  font-size: 11px;
  color: var(--color-muted);
}
.name-input {
  width: 100%;
  border: 1px solid var(--color-accent);
  border-radius: 4px;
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
  background: #fff;
  border-radius: 4px;
  font-size: 11px;
  padding: 1px 6px;
  color: #4b5563;
}
.slot-ops button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
