<script setup lang="ts">
/**
 * JsonPanel —— 右侧：当前槽位摘要（名称/页数/时长/首尾/峰值/均值）、
 * 强度档开关、可折叠 JSON 预览、导入/导出校验错误列表。
 */
import { computed, ref } from 'vue'
import { store } from '../../composables/store'
import { STRENGTH_OPTIONS } from '../../domain/interpolation'
import type { StrengthMode } from '../../domain/interpolation'
import { flattenSlotPoints } from '../../domain/interpolation'
import { POINTS_PER_PAGE } from '../../domain/waveform'
import type { ValidationIssue } from '../../domain/waveform'

const jsonOpen = ref(false)

const metrics = computed(() => {
  const s = store.selectedSlot.value
  if (!s || s.rows.length === 0) {
    return { name: '', pages: 0, seconds: 0, count: 0, first: null, last: null, peak: null, mean: null }
  }
  const flat = flattenSlotPoints(s)
  const sum = flat.reduce((a, b) => a + b, 0)
  return {
    name: s.name,
    pages: s.rows.length,
    seconds: s.rows.length * POINTS_PER_PAGE,
    count: flat.length,
    first: flat[0] ?? 0,
    last: flat[flat.length - 1] ?? 0,
    peak: Math.max(...flat),
    mean: flat.length ? Math.round((sum / flat.length) * 10) / 10 : 0,
  }
})

const allIssues = computed<ValidationIssue[]>(() => {
  const exp = store.exportIssues.value
  const imp = store.importIssues.value
  return [...imp, ...exp]
})

const errCount = computed(() => store.exportIssues.value.filter((i) => i.level === 'error').length)
const warnCount = computed(() => allIssues.value.filter((i) => i.level === 'warning').length)

function levelClass(l: ValidationIssue['level']): string {
  return l === 'error' ? 'lv-error' : l === 'warning' ? 'lv-warn' : 'lv-info'
}
function issueLabel(i: ValidationIssue): string {
  return i.slotIndex !== null ? `槽位 ${i.slotIndex + 1}` : '文件'
}

function onStrength(v: string): void {
  store.strengthMode.value = v as StrengthMode
}
</script>

<template>
  <div class="json-panel">
    <section class="block">
      <h3 class="panel-title">当前槽位</h3>
      <dl class="kv">
        <dt>名称</dt>
        <dd>{{ metrics.name || '（空）' }}</dd>
        <dt>页数</dt>
        <dd>{{ metrics.pages }}（最长 4）</dd>
        <dt>时长</dt>
        <dd>{{ metrics.seconds }} 秒</dd>
        <template v-if="metrics.count > 0">
          <dt>首值</dt>
          <dd>{{ metrics.first }}</dd>
          <dt>末值</dt>
          <dd>{{ metrics.last }}</dd>
          <dt>峰值</dt>
          <dd>{{ metrics.peak }}</dd>
          <dt>均值</dt>
          <dd>{{ metrics.mean }}</dd>
        </template>
        <template v-else>
          <dt>首值</dt>
          <dd>—</dd>
          <dt>末值</dt>
          <dd>—</dd>
          <dt>峰值</dt>
          <dd>—</dd>
          <dt>均值</dt>
          <dd>—</dd>
        </template>
      </dl>
    </section>

    <section class="block">
      <h3 class="panel-title">强度预览（只读叠加）</h3>
      <div class="strength-row">
        <select
          :value="store.strengthMode.value"
          @change="onStrength(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="o in STRENGTH_OPTIONS" :key="o.value" :value="o.value">
            {{ o.label }}
          </option>
        </select>
        <span class="note">停/低/中/高 = 0/0.33/0.66/1.0（假设，待 v2 规则替换）</span>
      </div>
    </section>

    <section class="block">
      <h3 class="panel-title" style="cursor: pointer" @click="jsonOpen = !jsonOpen">
        实时 JSON 预览 {{ jsonOpen ? '▾' : '▸' }}
        <span v-if="store.dirty.value" class="dirty-tag">未保存</span>
      </h3>
      <pre v-if="jsonOpen" class="json-pre">{{ store.exportText.value || '（暂无内容）' }}</pre>
    </section>

    <section class="block">
      <h3 class="panel-title">
        校验
        <span v-if="errCount" class="badge b-err">{{ errCount }} 错误</span>
        <span v-if="warnCount" class="badge b-warn">{{ warnCount }} 警告</span>
        <span v-if="!errCount && !warnCount" class="badge b-ok">OK</span>
      </h3>
      <ul v-if="allIssues.length" class="issues">
        <li v-for="(it, i) in allIssues" :key="i" :class="levelClass(it.level)">
          <span class="iloc">[{{ issueLabel(it) }}]</span> {{ it.message }}
        </li>
      </ul>
      <p v-else class="note">导入/导出均无提示。</p>
    </section>
  </div>
</template>

<style scoped>
.panel-title {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--color-text);
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
}
.block {
  margin-bottom: 16px;
}
.kv {
  display: grid;
  grid-template-columns: 52px 1fr;
  gap: 4px 8px;
  margin: 0;
  font-size: 13px;
}
.kv dt {
  color: var(--color-muted);
}
.kv dd {
  margin: 0;
  word-break: break-all;
}
.strength-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
select {
  padding: 3px 6px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  font: inherit;
}
.note {
  color: var(--color-muted);
  font-size: 12px;
}
.json-pre {
  background: #0f172a;
  color: #e2e8f0;
  padding: 10px;
  border-radius: var(--radius);
  font-size: 11px;
  line-height: 1.5;
  max-height: 240px;
  overflow: auto;
  white-space: pre;
}
.dirty-tag {
  background: #fef3c7;
  color: #b45309;
  font-size: 11px;
  padding: 0 6px;
  border-radius: 8px;
}
.badge {
  font-size: 11px;
  font-weight: 600;
  padding: 0 6px;
  border-radius: 8px;
}
.b-err {
  background: #fee2e2;
  color: #b91c1c;
}
.b-warn {
  background: #fef3c7;
  color: #b45309;
}
.b-ok {
  background: #dcfce7;
  color: #166534;
}
.issues {
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 12px;
}
.issues li {
  padding: 3px 0;
  border-bottom: 1px dashed #eee;
}
.iloc {
  color: var(--color-muted);
}
.lv-error {
  color: #b91c1c;
}
.lv-warn {
  color: #b45309;
}
.lv-info {
  color: #2563eb;
}
</style>
