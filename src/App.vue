<script setup lang="ts">
import { store } from './composables/store'
import FileBar from './features/file-bar/FileBar.vue'
import SlotList from './features/slot-list/SlotList.vue'
import WaveformEditor from './features/waveform-editor/WaveformEditor.vue'
import JsonPanel from './features/json-preview/JsonPanel.vue'
</script>

<template>
  <div class="app-shell">
    <FileBar />
    <main class="workspace">
      <div v-if="!store.loaded.value" class="welcome">
        <div class="welcome-kicker"><span>WAVEFORM CONTROL</span><i>01</i></div>
        <div class="welcome-mark" aria-hidden="true"><span></span><span></span><span></span></div>
        <h1>波形数据<br /><em>可视化终端</em></h1>
        <p class="welcome-lead">导入、校准并输出 optionalWaveformsData 波形载荷。</p>
        <div class="welcome-steps">
          <div><b>01</b><span>导入 JSON 文件<br />或粘贴数据载荷</span></div>
          <div><b>02</b><span>选择通道与槽位<br />编辑波形控制点</span></div>
          <div><b>03</b><span>检查实时校验<br />导出标准数据</span></div>
        </div>
        <p class="hint"><span class="secure-dot"></span>LOCAL PROCESSING · 数据仅在当前浏览器内处理</p>
      </div>
      <template v-else>
        <aside class="col-left"><SlotList /></aside>
        <section class="col-center"><WaveformEditor /></section>
        <aside class="col-right"><JsonPanel /></aside>
      </template>
    </main>
  </div>
</template>

<style scoped>
.app-shell { display: flex; flex-direction: column; height: 100%; position: relative; z-index: 1; }
.workspace { display: grid; grid-template-columns: 254px minmax(480px, 1fr) 326px; gap: 10px; padding: 10px; flex: 1; min-height: 0; }
.col-left, .col-center, .col-right { position: relative; background: linear-gradient(145deg, rgba(19,32,40,.96), rgba(12,23,29,.96)); border: 1px solid var(--color-border); box-shadow: inset 0 1px rgba(255,255,255,.025), 0 10px 30px rgba(0,0,0,.16); padding: 14px; overflow: auto; min-height: 0; animation: panel-in 420ms ease both; }
.col-left { animation-delay: 50ms; } .col-center { animation-delay: 100ms; } .col-right { animation-delay: 150ms; }
.col-left::before, .col-center::before, .col-right::before { content: ''; position: absolute; top: -1px; left: 14px; width: 46px; height: 2px; background: var(--color-accent); box-shadow: 50px 0 var(--color-cyan); }
.welcome { grid-column: 1 / -1; margin: auto; width: min(780px, 90vw); min-height: 470px; position: relative; overflow: hidden; color: var(--color-text); background: linear-gradient(125deg, rgba(18,33,40,.96), rgba(10,20,26,.98)); border: 1px solid var(--color-border-strong); padding: 46px 52px; box-shadow: 0 24px 80px rgba(0,0,0,.35), inset 0 1px rgba(255,255,255,.04); animation: panel-in 520ms ease both; }
.welcome::before { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 49.8%, rgba(114,211,212,.06) 50%, transparent 50.2%), linear-gradient(rgba(114,211,212,.035) 1px, transparent 1px); background-size: 100% 100%, 100% 24px; pointer-events: none; }
.welcome::after { content: 'OMAO // TERMINAL_READY'; position: absolute; right: -56px; bottom: 72px; rotate: -90deg; color: #52717c; font: 10px/1 ui-monospace, monospace; letter-spacing: 2px; }
.welcome-kicker { display: flex; align-items: center; justify-content: space-between; color: var(--color-cyan); font: 600 11px/1 ui-monospace, monospace; letter-spacing: 2px; position: relative; z-index: 1; }
.welcome-kicker::after { content: ''; position: absolute; left: 166px; right: 40px; height: 1px; background: linear-gradient(90deg, var(--color-border-strong), transparent); }
.welcome-kicker i { color: var(--color-accent); font-style: normal; }
.welcome-mark { display: flex; gap: 5px; margin: 46px 0 18px; position: relative; z-index: 1; }
.welcome-mark span { width: 7px; height: 28px; background: var(--color-accent); transform: skewX(-18deg); } .welcome-mark span:nth-child(2) { height: 18px; opacity: .65; } .welcome-mark span:nth-child(3) { height: 10px; opacity: .35; }
.welcome h1 { margin: 0; position: relative; z-index: 1; font-size: clamp(38px, 6vw, 68px); line-height: .98; letter-spacing: -.055em; font-weight: 800; }
.welcome h1 em { color: transparent; -webkit-text-stroke: 1px #6c8791; font-style: normal; }
.welcome-lead { position: relative; z-index: 1; margin: 22px 0 36px; color: #9bafb7; letter-spacing: .04em; }
.welcome-steps { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(3, 1fr); border-top: 1px solid var(--color-border); border-bottom: 1px solid var(--color-border); }
.welcome-steps > div { display: flex; gap: 13px; align-items: center; min-height: 78px; padding: 12px; border-right: 1px solid var(--color-border); }
.welcome-steps > div:last-child { border-right: 0; } .welcome-steps b { color: var(--color-accent); font: 600 11px/1 ui-monospace, monospace; } .welcome-steps span { color: #aab9bf; font-size: 12px; line-height: 1.65; }
.welcome .hint { position: relative; z-index: 1; display: flex; align-items: center; gap: 8px; margin: 24px 0 0; color: var(--color-muted); font: 10px/1 ui-monospace, monospace; letter-spacing: 1px; }
.secure-dot { width: 6px; height: 6px; background: var(--color-ok); box-shadow: 0 0 10px var(--color-ok); animation: status-pulse 2s infinite; }
@media (max-width: 1080px) { .workspace { grid-template-columns: 220px minmax(460px, 1fr); } .col-right { grid-column: 1 / -1; } }
@media (max-width: 760px) { body { overflow: auto; } .app-shell { height: auto; min-height: 100%; } .workspace { display: flex; flex-direction: column; } .col-left, .col-center, .col-right { min-height: 280px; } .welcome { padding: 32px 24px; } .welcome-steps { grid-template-columns: 1fr; } .welcome-steps > div { border-right: 0; border-bottom: 1px solid var(--color-border); } }
</style>
