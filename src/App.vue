<script setup lang="ts">
// 单页三栏布局：顶栏(文件) + 左(12 槽位) / 中(波形编辑画布) / 右(属性·JSON·校验)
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
        <h1>OMAO 波形 JSON 可视化编辑器</h1>
        <p>本地单机工具：导入 / 可视化 / 编辑 / 导出波形 JSON（optionalWaveformsData 载荷）。</p>
        <ol>
          <li>点击顶部「导入 JSON」选择文件，或直接把 <code>.json</code> 拖入窗口、粘贴内容。</li>
          <li>或点击「新建」，从 <strong>摇摆 / 震动</strong> 的空模板或内置预设起步。</li>
          <li>左侧选槽位 → 中间拖拽/输入编辑控制点 → 右侧看实时 JSON 与校验 → 「导出 JSON」。</li>
        </ol>
        <p class="hint">无后端、无 BLE、无账号；数据仅在浏览器内处理。</p>
      </div>

      <template v-else>
        <aside class="col-left">
          <SlotList />
        </aside>
        <section class="col-center">
          <WaveformEditor />
        </section>
        <aside class="col-right">
          <JsonPanel />
        </aside>
      </template>
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.workspace {
  display: grid;
  grid-template-columns: 248px 1fr 336px;
  gap: 12px;
  padding: 12px;
  flex: 1;
  min-height: 0;
}
.col-left,
.col-center,
.col-right {
  background: var(--color-panel);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  padding: 12px;
  overflow: auto;
  min-height: 0;
}
.welcome {
  grid-column: 1 / -1;
  margin: 8vh auto 0;
  max-width: 640px;
  text-align: center;
  color: var(--color-text);
  background: var(--color-panel);
  border: 1px solid var(--color-border);
  border-radius: 10px;
  padding: 32px 28px;
}
.welcome h1 {
  font-size: 22px;
}
.welcome p {
  color: #4b5563;
}
.welcome ol {
  text-align: left;
  line-height: 1.9;
}
.welcome .hint {
  color: var(--color-muted);
  font-size: 13px;
}
</style>
