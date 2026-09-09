import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue()],
  // Electron 使用 file:// 加载 dist/index.html，需要相对资源路径。
  base: './',
})
