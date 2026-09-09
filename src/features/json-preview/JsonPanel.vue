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

/** 当前档位的公式/语义说明（v2《控制器及蓝牙需求260204》） */
const strengthDesc = computed(() => {
  switch (store.strengthMode.value) {
    case 'off':
      return '关：关闭强度叠加，画布仅显示原始波形'
    case 'weak':
      return '弱：15 + 0.53(x−15)（向 15 收缩）'
    case 'medium':
      return '中：15 + 0.76(x−15)（向 15 收缩）'
    case 'strong':
      return '强：x（原值透传，基准）'
  }
})
</script>

<template>
  <div class="json-panel">
    <section class="block">
      <h3 class="panel-title"><span>CURRENT SLOT</span><i>METRICS</i></h3>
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
      <h3 class="panel-title"><span>SIGNAL GAIN</span><i>PREVIEW</i></h3>
      <div class="strength-row">
        <select
          :value="store.strengthMode.value"
          @change="onStrength(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="o in STRENGTH_OPTIONS" :key="o.value" :value="o.value">
            {{ o.label }}
          </option>
        </select>
        <span class="note strength-desc">{{ strengthDesc }}</span>
      </div>
      <p class="strength-foot">
        变换作用于每个 200ms 采样点并统一 clamp(0–100)；开启（弱/中/强）时画布同时叠加三条对比曲线、当前档高亮，「关」仅显示原始波形。
      </p>
    </section>

    <section class="block">
      <h3 class="panel-title" style="cursor: pointer" @click="jsonOpen = !jsonOpen">
        <span>JSON PAYLOAD {{ jsonOpen ? '−' : '+' }}</span>
        <span v-if="store.dirty.value" class="dirty-tag">未保存</span>
      </h3>
      <pre v-if="jsonOpen" class="json-pre">{{ store.exportText.value || '（暂无内容）' }}</pre>
    </section>

    <section class="block">
      <h3 class="panel-title">
        <span>VALIDATION</span>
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
  margin: 0 0 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--color-border);
  font: 600 10px/1 ui-monospace, monospace;
  letter-spacing: 1.2px;
  color: var(--color-cyan);
  display: flex;
  align-items: center;
  gap: 6px;
}
.panel-title span::before { content: '▰'; color: var(--color-accent); margin-right: 7px; }
.panel-title i { margin-left: auto; color: var(--color-muted); font-size: 9px; font-style: normal; font-weight: 400; }
.block {
  margin-bottom: 14px;
  padding: 11px;
  background: rgba(7,16,21,.24);
  border: 1px solid rgba(42,59,69,.72);
}
.kv {
  display: grid;
  grid-template-columns: 52px 1fr;
  gap: 4px 8px;
  margin: 0;
  font-size: 12px;
}
.kv dt {
  color: var(--color-muted);
  font: 10px/1.6 ui-monospace, monospace;
}
.kv dd {
  margin: 0;
  word-break: break-all;
  color: #cddbdd;
  text-align: right;
  font-family: ui-monospace, monospace;
}
.strength-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
select {
  padding: 5px 24px 5px 8px;
  color: var(--color-text);
  background: #0d1b21;
  border: 1px solid var(--color-border);
  border-radius: 2px;
  font: inherit;
}
.note {
  color: var(--color-muted);
  font-size: 12px;
}
.strength-desc {
  color: var(--color-cyan);
}
.strength-foot {
  margin: 6px 0 0;
  color: var(--color-muted);
  font-size: 11px;
  line-height: 1.6;
}
.json-pre {
  background: #071116;
  color: #9fcfd0;
  padding: 10px;
  border: 1px solid #243b44;
  border-radius: 2px;
  font-size: 11px;
  line-height: 1.5;
  max-height: 240px;
  overflow: auto;
  white-space: pre;
}
.dirty-tag {
  background: var(--color-accent-weak);
  color: var(--color-accent-strong);
  font-size: 11px;
  padding: 0 6px;
  border-radius: 8px;
}
.badge {
  font-size: 11px;
  font-weight: 600;
  padding: 0 6px;
  border-radius: 2px;
  margin-left: auto;
}
.b-err {
  background: rgba(239,108,108,.12);
  color: var(--color-danger);
}
.b-warn {
  background: rgba(240,188,103,.12);
  color: var(--color-warn);
}
.b-ok {
  background: rgba(122,213,170,.12);
  color: var(--color-ok);
}
.issues {
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 12px;
}
.issues li {
  padding: 3px 0;
  border-bottom: 1px dashed var(--color-border);
}
.iloc {
  color: var(--color-muted);
}
.lv-error {
  color: var(--color-danger);
}
.lv-warn {
  color: var(--color-warn);
}
.lv-info {
  color: var(--color-cyan);
}
</style>
