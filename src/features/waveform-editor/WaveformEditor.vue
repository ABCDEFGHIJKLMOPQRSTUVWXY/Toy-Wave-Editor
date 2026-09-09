<script setup lang="ts">
/**
 * WaveformEditor —— 中间栏：当前槽位页管理、撤销/重做、播放预览 + SVG 画布。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { store } from '../../composables/store'
import WaveformCanvas from './WaveformCanvas.vue'
import { POINTS_PER_PAGE, totalSeconds } from '../../domain/waveform'

const playing = ref(false)
const playMs = ref(-1) // -1 = 未在播放
let raf = 0
let last = 0
const tip = ref('')

const slot = computed(() => store.selectedSlot.value)
const name = computed(() => slot.value?.name ?? '')
const rows = computed(() => slot.value?.rows.length ?? 0)
const totalSecs = computed(() => (slot.value ? totalSeconds(slot.value) : 0))
const durationMs = computed(() => totalSecs.value * 1000)

function showTip(t: string): void {
  tip.value = t
  window.setTimeout(() => {
    if (tip.value === t) tip.value = ''
  }, 2500)
}

function addPage(): void {
  const r = store.addPage(store.selectedIndex.value)
  if (!r.ok) showTip(r.message ?? '')
}
function removePage(): void {
  const r = store.removeLastPage(store.selectedIndex.value)
  if (!r.ok) showTip(r.message ?? '')
}

function togglePlay(): void {
  if (playing.value) {
    stop()
  } else {
    if (rows.value === 0) {
      showTip('空槽无数据，无法预览')
      return
    }
    playMs.value = 0
    playing.value = true
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }
}

function tick(now: number): void {
  if (!playing.value) return
  const dt = now - last
  last = now
  const d = durationMs.value || 1
  playMs.value = ((playMs.value + dt) % d + d) % d
  raf = requestAnimationFrame(tick)
}

function stop(): void {
  playing.value = false
  cancelAnimationFrame(raf)
  playMs.value = -1
}

watch(
  () => store.selectedIndex.value,
  () => {
    stop()
  },
)

onBeforeUnmount(stop)

const fmt = computed(() => {
  if (playMs.value < 0) return ''
  const s = Math.floor(playMs.value / 1000)
  const ms = Math.floor((playMs.value % 1000) / 100)
  return `${s}.${ms}s`
})
</script>

<template>
  <div class="editor">
    <header class="editor-head">
      <div class="slot-name">
        <span class="badge">UNIT {{ String(store.selectedIndex.value + 1).padStart(2, '0') }}</span>
        <strong>{{ name || '（空槽·未命名）' }}</strong>
        <span v-if="slot" class="meta">{{ rows }} 页 · {{ totalSecs }} 秒</span>
        <span v-else class="meta">未加载</span>
        <span v-if="fmt" class="playtime">{{ fmt }}</span>
      </div>
      <div class="actions">
        <button type="button" :disabled="!store.canUndo.value" @click="store.undo()">撤销</button>
        <button type="button" :disabled="!store.canRedo.value" @click="store.redo()">重做</button>
        <button type="button" @click="addPage">＋ 新增页 <small>{{ rows }}/4</small></button>
        <button type="button" :disabled="rows === 0" @click="removePage">－ 删末页</button>
        <button type="button" class="primary" @click="togglePlay">
          {{ playing ? 'Ⅱ 暂停' : '▶ 预览' }}
        </button>
      </div>
    </header>

    <div class="canvas-area">
      <WaveformCanvas :play-ms="playMs" />
    </div>
    <p v-if="tip" class="tip">{{ tip }}</p>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
}
.editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--color-border);
}
.slot-name {
  display: flex;
  align-items: center;
  gap: 10px;
}
.badge {
  background: var(--color-accent);
  color: #172127;
  padding: 4px 7px;
  border-radius: 2px;
  font: 700 10px/1 ui-monospace, monospace;
  letter-spacing: .7px;
}
.slot-name strong { font-size: 15px; letter-spacing: .02em; }
.actions button small { color: var(--color-muted); font: 10px ui-monospace, monospace; }
.meta,
.playtime {
  color: var(--color-muted);
  font-size: 12px;
}
.playtime {
  color: var(--color-accent-strong);
  font-weight: 600;
}
.actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.actions button,
.canvas-toolbar button {
  border: 1px solid var(--color-border);
  background: rgba(20,36,44,.8);
  color: #c4d2d6;
  padding: 4px 10px;
  border-radius: 2px;
  font-size: 12px;
  transition: .16s ease;
}
.actions button:hover:not(:disabled), .canvas-toolbar button:hover { border-color: var(--color-cyan); color: var(--color-cyan); background: var(--color-cyan-weak); transform: translateY(-1px); }
.actions button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.actions .primary {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: #172127;
  font-weight: 700;
}
.canvas-area {
  overflow-x: auto;
  min-height: 0;
}
.tip {
  color: var(--color-danger);
  margin: 0;
  font-size: 13px;
  padding: 8px;
  border: 1px solid rgba(239,108,108,.3);
  background: rgba(239,108,108,.08);
}
</style>
