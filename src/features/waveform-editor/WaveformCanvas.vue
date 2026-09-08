<script setup lang="ts">
/**
 * WaveformCanvas —— 手写 SVG 波形编辑画布。
 * 行=页(1..4) 的数据被拍平为连续秒轴（0..totalSeconds-1，页界每 8s 标记）；
 * 交互：拖点改值 / 点击选中 / 方向键微调 / 数值输入；叠加 200ms 信号曲线 + 强度档 + 播放游标。
 */
import { computed, ref, watch } from 'vue'
import { store } from '../../composables/store'
import {
  POINTS_PER_PAGE,
  MIN_ACTIVE,
  totalSeconds,
} from '../../domain/waveform'
import { stepLegalValue } from '../../domain/quantize'
import { slotSignalCurve } from '../../domain/interpolation'
import type { StrengthMode } from '../../domain/interpolation'

// 几何参数（viewBox 用户坐标）
const PAD_L = 46
const PAD_R = 18
const PAD_T = 30
const PAD_B = 30
const SEC_W = 44
const PLOT_H = 320

const props = defineProps<{ playMs: number }>()

const svgEl = ref<SVGSVGElement | null>(null)
const editing = ref(false)
const dragStartMoved = ref(false)
// 选中点（page, col）
const selPage = ref(0)
const selCol = ref(0)
const selError = ref('')

const slot = computed(() => store.selectedSlot.value)
const slotIndex = computed(() => store.selectedIndex.value)

const totalSecs = computed(() => (slot.value ? totalSeconds(slot.value) : 0))
const height = computed(() => PAD_T + PLOT_H + PAD_B)
const width = computed(() => PAD_L + Math.max(totalSecs.value, 1) * SEC_W + PAD_R)

function xOfSecond(s: number): number {
  return PAD_L + s * SEC_W
}
function yOfValue(v: number): number {
  return PAD_T + ((100 - v) / 100) * PLOT_H
}
function secondOfX(x: number): number {
  return (x - PAD_L) / SEC_W
}
function valueOfY(y: number): number {
  const v = ((PAD_T + PLOT_H - y) / PLOT_H) * 100
  return Math.min(100, Math.max(0, Math.round(v)))
}

// 全部控制点（拍平秒序）
interface Pt {
  page: number
  col: number
  x: number
  y: number
  value: number
}
const points = computed<Pt[]>(() => {
  const s = slot.value
  if (!s) return []
  const out: Pt[] = []
  s.rows.forEach((row, p) => {
    row.forEach((value, c) => {
      out.push({
        page: p,
        col: c,
        x: xOfSecond(p * POINTS_PER_PAGE + c),
        y: yOfValue(value),
        value,
      })
    })
  })
  return out
})

const controlPolyline = computed(() =>
  points.value.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
)

// 200ms 信号曲线（含强度档），只读叠加
const signalCurve = computed<{ d: string; has: boolean }>(() => {
  const s = slot.value
  if (!s || s.rows.length === 0) return { d: '', has: false }
  const sig = slotSignalCurve(s, store.strengthMode.value)
  const step = 1 / 5 // 每 200ms
  let d = ''
  sig.forEach((v, k) => {
    const x = PAD_L + k * step * SEC_W
    const y = yOfValue(v)
    d += (k === 0 ? 'M' : 'L') + `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return { d, has: true }
})

const selPoint = computed<Pt | null>(() =>
  points.value.find((p) => p.page === selPage.value && p.col === selCol.value) ?? null,
)

const yTicks = [0, 20, 40, 60, 80, 100]
const pageCount = computed(() => slot.value?.rows.length ?? 0)

// 页标签
const pageHeaders = computed(() => {
  const n = pageCount.value
  return Array.from({ length: n }, (_, i) => ({
    i,
    x: xOfSecond(i * POINTS_PER_PAGE) + (POINTS_PER_PAGE * SEC_W) / 2,
  }))
})
// 网格：逐秒细线（页界加粗）
const secondMarks = computed(() => {
  const arr: Array<{ x: number; isPage: boolean; label: boolean }> = []
  for (let s = 0; s < totalSecs.value; s++) {
    const isPage = s > 0 && s % POINTS_PER_PAGE === 0
    arr.push({ x: xOfSecond(s), isPage, label: s % 2 === 0 })
  }
  return arr
})

// 未选中槽位或空槽的提示
const emptyState = computed(() => !slot.value || slot.value.rows.length === 0)

watch(
  () => slot.value,
  () => {
    selPage.value = 0
    selCol.value = 0
    selError.value = ''
  },
)

function selectNear(x: number, y: number): boolean {
  if (!slot.value || slot.value.rows.length === 0) return false
  const sRaw = secondOfX(x)
  const s = Math.round(sRaw)
  const maxSec = totalSecs.value - 1
  if (s < 0 || s > maxSec) return false
  if (Math.abs(x - xOfSecond(s)) > SEC_W * 0.6) return false
  const y0 = yOfValue(0)
  const y100 = yOfValue(100)
  if (y < y100 - 14 || y > y0 + 14) return false // 限制在绘图区附近
  selPage.value = Math.floor(s / POINTS_PER_PAGE)
  selCol.value = s % POINTS_PER_PAGE
  return true
}

function updateFromY(y: number): void {
  if (!slot.value || slot.value.rows.length === 0) return
  const v = valueOfY(y)
  store.setPointRaw(slotIndex.value, selPage.value, selCol.value, v)
}

function onPointerDown(e: PointerEvent): void {
  if (emptyState.value) return
  const p = toSvg(e)
  if (!selectNear(p.x, p.y)) return
  editing.value = true
  dragStartMoved.value = false
  store.beginPointDrag()
  if (svgEl.value) {
    svgEl.value.setPointerCapture(e.pointerId)
    svgEl.value.focus({ preventScroll: true })
  }
  updateFromY(p.y)
}

function onPointerMove(e: PointerEvent): void {
  if (!editing.value) return
  const p = toSvg(e)
  if (!dragStartMoved.value) {
    dragStartMoved.value = true
  }
  updateFromY(p.y)
}

function onPointerUp(e: PointerEvent): void {
  if (!editing.value) return
  editing.value = false
  if (svgEl.value && svgEl.value.hasPointerCapture(e.pointerId)) {
    svgEl.value.releasePointerCapture(e.pointerId)
  }
  store.commitSlotNormalize(slotIndex.value)
}

function toSvg(e: { clientX: number; clientY: number }): { x: number; y: number } {
  const svg = svgEl.value
  if (!svg) return { x: 0, y: 0 }
  const pt = svg.createSVGPoint()
  pt.x = e.clientX
  pt.y = e.clientY
  const ctm = svg.getScreenCTM()
  if (!ctm) return { x: 0, y: 0 }
  const q = pt.matrixTransform(ctm.inverse())
  return { x: q.x, y: q.y }
}

function onKeydown(e: KeyboardEvent): void {
  if (emptyState.value || !selPoint.value) return
  const s = slot.value
  if (!s) return
  const { page, col } = selPoint.value
  const cur = s.rows[page]?.[col] ?? 0
  let handled = true
  if (e.key === 'ArrowUp') {
    store.setPointValue(slotIndex.value, page, col, stepLegalValue(cur, 1))
  } else if (e.key === 'ArrowDown') {
    store.setPointValue(slotIndex.value, page, col, stepLegalValue(cur, -1))
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const dir = e.key === 'ArrowRight' ? 1 : -1
    const n = s.rows.length
    let np = page
    let nc = col + dir
    if (nc < 0) {
      if (np > 0) {
        np -= 1
        nc = POINTS_PER_PAGE - 1
      } else {
        nc = 0
      }
    } else if (nc >= POINTS_PER_PAGE) {
      if (np + 1 < n) {
        np += 1
        nc = 0
      } else {
        nc = POINTS_PER_PAGE - 1
      }
    }
    selPage.value = np
    selCol.value = nc
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    store.setPointValue(slotIndex.value, page, col, 0)
  } else {
    handled = false
  }
  if (handled) e.preventDefault()
}

// 数值输入
const inputText = ref('')
watch(selPoint, (p) => {
  inputText.value = p ? String(p.value) : ''
})
function commitNumber(): void {
  if (!selPoint.value) return
  const num = Number(inputText.value)
  if (Number.isNaN(num)) {
    selError.value = '请输入数字'
    return
  }
  const v = Math.round(num)
  if (v < 0 || v > 100) {
    selError.value = '范围 0–100'
    return
  }
  selError.value = ''
  store.setPointValue(slotIndex.value, selPage.value, selCol.value, v)
  inputText.value = String(store.selectedSlot.value?.rows[selPage.value]?.[selCol.value] ?? v)
}
function stepSel(dir: number): void {
  if (!selPoint.value) return
  const s = slot.value
  if (!s) return
  const cur = s.rows[selPage.value]?.[selCol.value] ?? 0
  store.setPointValue(slotIndex.value, selPage.value, selCol.value, stepLegalValue(cur, dir))
  inputText.value = String(store.selectedSlot.value?.rows[selPage.value]?.[selCol.value] ?? 0)
}

const strengthLabel = computed(
  () => store.strengthMode.value === 'high' ? '高' : store.strengthMode.value === 'medium' ? '中' : store.strengthMode.value === 'low' ? '低' : '停',
)

function yLabel(v: number): string {
  return String(v)
}
function strengthClass(m: StrengthMode): string {
  return m === 'off' ? 'tag-off' : m === 'low' ? 'tag-low' : m === 'medium' ? 'tag-medium' : 'tag-high'
}
</script>

<template>
  <div class="wave-canvas-wrap">
    <div class="canvas-toolbar" v-if="slot && slot.rows.length > 0">
      <span class="sel-hint">
        选中：第 {{ selPage + 1 }} 页 · 第 {{ selCol + 1 }} 秒
        （值 {{ selPoint ? selPoint.value : '—' }}）
      </span>
      <span class="strength-chip" :class="strengthClass(store.strengthMode.value)">
        强度 {{ strengthLabel }}
      </span>
      <div class="point-input">
        <button type="button" @click="stepSel(-1)" title="下">−</button>
        <input
          v-model="inputText"
          type="number"
          min="0"
          max="100"
          @change="commitNumber"
          @keyup.enter="commitNumber"
        />
        <button type="button" @click="stepSel(1)" title="上">+</button>
        <span v-if="selError" class="err">{{ selError }}</span>
      </div>
      <span class="key-hint">方向键微调 · Delete 清零 · 拖拽圆点</span>
    </div>

    <div v-if="!slot" class="empty">请先在左侧选择或新建一个波形槽位。</div>
    <div v-else-if="slot.rows.length === 0" class="empty">
      空槽「{{ slot.name || '未命名' }}」：点击上方「新增页」开始编辑控制点。
    </div>
    <svg
      v-else
      ref="svgEl"
      class="wave-svg"
      :viewBox="`0 0 ${width} ${height}`"
      :style="{ width: width + 'px', height: height + 'px' }"
      tabindex="0"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @keydown="onKeydown"
    >
      <!-- 网格：横向 -->
      <g class="grid-h">
        <line v-for="v in yTicks" :key="'h' + v" :x1="PAD_L" :x2="width - PAD_R" :y1="yOfValue(v)" :y2="yOfValue(v)" />
        <text v-for="v in yTicks" :key="'hl' + v" class="y-label" :x="PAD_L - 6" :y="yOfValue(v) + 4" text-anchor="end">
          {{ yLabel(v) }}
        </text>
      </g>
      <!-- 0 底线 -->
      <line class="zero-line" :x1="PAD_L" :x2="width - PAD_R" :y1="yOfValue(0)" :y2="yOfValue(0)" />
      <!-- 15 底线（虚线） -->
      <line class="min-line" :x1="PAD_L" :x2="width - PAD_R" :y1="yOfValue(MIN_ACTIVE)" :y2="yOfValue(MIN_ACTIVE)" />
      <text class="min-label" :x="width - PAD_R" :y="yOfValue(MIN_ACTIVE) - 4" text-anchor="end">15 底线</text>

      <!-- 网格：纵向逐秒 / 页界 -->
      <g class="grid-v">
        <line
          v-for="m in secondMarks"
          :key="'v' + m.x"
          :class="m.isPage ? 'sec-line page-line' : 'sec-line'"
          :x1="m.x"
          :x2="m.x"
          :y1="PAD_T"
          :y2="PAD_T + PLOT_H"
        />
      </g>

      <!-- 200ms 设备侧信号曲线（只读，含强度档） -->
      <path v-if="signalCurve.has" class="signal-curve" :d="signalCurve.d" />

      <!-- 页标题 -->
      <text v-for="ph in pageHeaders" :key="'p' + ph.i" class="page-label" :x="ph.x" :y="16" text-anchor="middle">
        第 {{ ph.i + 1 }} 页
      </text>

      <!-- 秒标签 -->
      <text
        v-for="m in secondMarks"
        v-show="m.label"
        :key="'x' + m.x"
        class="x-label"
        :x="m.x + 2"
        :y="PAD_T + PLOT_H + 16"
      >
        {{ m.x === PAD_L ? '' : secondOfX(m.x) }}
      </text>

      <!-- 控制点折线 -->
      <polyline class="control-line" :points="controlPolyline" />
      <!-- 控制点 -->
      <g class="dots">
        <g v-for="p in points" :key="p.page + '-' + p.col">
          <circle
            class="dot-hit"
            :cx="p.x"
            :cy="p.y"
            r="9"
            @pointerdown="onPointerDown"
          />
          <circle
            v-if="p.page === selPage && p.col === selCol"
            class="dot-selected-ring"
            :cx="p.x"
            :cy="p.y"
            r="7"
          />
          <circle
            class="dot"
            :cx="p.x"
            :cy="p.y"
            r="4.5"
            :class="{ 'dot-zero': p.value === 0 }"
          />
        </g>
      </g>

      <!-- 播放游标 -->
      <g v-if="props.playMs >= 0 && totalSecs > 0">
        <line
          class="play-line"
          :x1="PAD_L + (props.playMs / 1000) * SEC_W"
          :x2="PAD_L + (props.playMs / 1000) * SEC_W"
          :y1="PAD_T"
          :y2="PAD_T + PLOT_H"
        />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.wave-canvas-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.canvas-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 13px;
}
.sel-hint {
  font-weight: 500;
}
.point-input {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.point-input button {
  width: 24px;
  height: 24px;
  line-height: 1;
  border: 1px solid var(--color-border);
  background: #fff;
  border-radius: 4px;
}
.point-input input {
  width: 64px;
  padding: 3px 6px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  text-align: center;
}
.err {
  color: var(--color-danger);
}
.key-hint {
  color: var(--color-muted);
}
.empty {
  color: var(--color-muted);
  padding: 32px 12px;
  text-align: center;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius);
}
.wave-svg {
  display: block;
  max-width: 100%;
  outline: none;
  background: #fff;
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  touch-action: none;
  user-select: none;
}
.grid-h line,
.grid-v line {
  stroke: #eef1f5;
  stroke-width: 1;
}
.grid-h .sec-line,
.grid-v .sec-line {
  stroke: #f0f3f7;
}
.page-line {
  stroke: #d7dbe2;
}
.zero-line {
  stroke: #9aa1ab;
  stroke-width: 1.4;
}
.min-line {
  stroke: #dc2626;
  stroke-width: 1;
  stroke-dasharray: 5 4;
}
.min-label {
  fill: #dc2626;
  font-size: 10px;
}
.y-label {
  fill: var(--color-muted);
  font-size: 10px;
}
.x-label {
  fill: var(--color-muted);
  font-size: 9px;
}
.page-label {
  fill: #666;
  font-size: 12px;
  font-weight: 600;
}
.signal-curve {
  fill: none;
  stroke: #f59e0b;
  stroke-width: 1.1;
  stroke-opacity: 0.75;
}
.control-line {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 2;
}
.dot-hit {
  fill: transparent;
  stroke: transparent;
}
.dot {
  fill: var(--color-accent);
  stroke: #fff;
  stroke-width: 1;
}
.dot-zero {
  fill: #6b7280;
}
.dot-selected-ring {
  fill: none;
  stroke: #f59e0b;
  stroke-width: 2.5;
}
.play-line {
  stroke: #7c3aed;
  stroke-width: 1.6;
}
.strength-chip {
  padding: 1px 8px;
  border-radius: 10px;
  font-size: 12px;
}
.tag-high {
  background: #e8f0fe;
  color: #1d4ed8;
}
.tag-medium {
  background: #fef3c7;
  color: #b45309;
}
.tag-low {
  background: #ecfdf5;
  color: #047857;
}
.tag-off {
  background: #f3f4f6;
  color: #6b7280;
}
</style>
